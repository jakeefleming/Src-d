import Upload from '../models/Upload.js';
import User from '../models/User.js';
import Target from '../models/Target.js';
import Dashboard from '../models/Dashboard.js';
import { parseCSV, companyToTarget, inferIndustryFromText } from '../utils/csvParser.js';
import { thesisToCsv, thesisToCustomWeights } from '../utils/thesisToCsvService.js';
import { runScoring } from '../utils/scoringService.js';
import { processCSVWithPython } from '../utils/pythonService.js';

const DEFAULT_EBITDA_PER_EMPLOYEE = Number(process.env.EBITDA_PER_EMPLOYEE || 200000);

function assertDBConnected() {
  if (!User.db?.client?.topology?.isConnected?.() && !process.env.MONGODB_URI) {
    const err = new Error('Database not connected. Set MONGODB_URI to enable persistence.');
    err.status = 503;
    throw err;
  }
}

export async function listUploads(req, res, next) {
  try {
    assertDBConnected();
    const { userId } = req.params;
    const uploads = await Upload.find({ user: userId }).sort({ createdAt: -1 });
    res.json(uploads);
  } catch (err) {
    next(err);
  }
}

export async function createUpload(req, res, next) {
  try {
    assertDBConnected();
    const { userId } = req.params;
    const payload = { ...req.body, user: userId };
    const created = await Upload.create(payload);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

/**
 * Convert processing results (from Python script) to Target format
 * This includes scraped/enriched data
 */
function processingResultToTarget(result, userId, uploadId) {
  return {
    userId: userId,
    uploadId: uploadId,
    name: result.name || result.company_name || 'Unknown Company',
    industry: result.industry || result.sector || 'Uncategorized',
    location: result.location || result.city || '',
    headcount: result.headcount || result.employees || 0,
    score: result.score || result.fit_score || 50,
    description: result.description || result.summary || '',
    website: result.website || result.url || '',
    revenue: result.revenue || result.revenue_range || '',
    ebitda: result.ebitda || result.estimated_ebitda || '',
    scrapedData: result, // Store full scraped data
    featured: false,
    stage: null,
  };
}

/**
 * Normalize company name for matching (lowercase, trim, remove special chars, collapse whitespace)
 */
function normalizeName(name) {
  return (name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s]/g, '') // Remove special chars
    .replace(/\s+/g, ' '); // Collapse multiple spaces to single space
}

function firstNonEmpty(...values) {
  for (const value of values) {
    if (value == null) continue;
    const text = String(value).trim();
    if (text) return text;
  }
  return '';
}

function toNumber(value) {
  if (value == null) return NaN;
  if (typeof value === 'number') return value;
  const cleaned = String(value).replace(/[^0-9.-]/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function estimateEbitdaFromHeadcount(headcountValue) {
  const headcount = toNumber(headcountValue);
  if (!Number.isFinite(headcount) || headcount <= 0) return '';
  if (!Number.isFinite(DEFAULT_EBITDA_PER_EMPLOYEE) || DEFAULT_EBITDA_PER_EMPLOYEE <= 0) return '';
  const ebitdaMillions = (headcount * DEFAULT_EBITDA_PER_EMPLOYEE) / 1_000_000;
  return ebitdaMillions.toFixed(2).replace(/\.?0+$/, '');
}

function getContactsCount(scraped) {
  if (!scraped) return 0;
  const raw = scraped.Apollo_Contacts;
  if (!raw) return 0;
  try {
    const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(arr) ? arr.length : 0;
  } catch {
    return 0;
  }
}

function resolveCompanyEbitda(target, scraped = {}) {
  const explicit = firstNonEmpty(
    target?.ebitda,
    scraped?.ebitda,
    scraped?.estimated_ebitda,
    target?.['EBITDA ($M)']
  );
  if (explicit) return explicit;
  const estimatedEmployees = toNumber(
    target?.headcount ?? scraped?.headcount ?? scraped?.employees ?? scraped?.estimated_num_employees
  );
  const contactsCount = getContactsCount(scraped);
  const effectiveHeadcount = Math.max(
    Number.isFinite(estimatedEmployees) ? estimatedEmployees : 0,
    contactsCount || 0
  );
  return estimateEbitdaFromHeadcount(effectiveHeadcount);
}

function resolveCompanyCountry(target, scraped = {}) {
  const explicit = firstNonEmpty(
    scraped?.country,
    scraped?.hq_country,
    scraped?.hqCountry,
    scraped?.headquarters_country,
    target?.country,
    target?.location,
    scraped?.location,
    scraped?.city
  );
  if (!explicit) return 'Unknown';
  if (!explicit.includes(',')) return explicit;
  const parts = explicit.split(',').map((p) => p.trim()).filter(Boolean);
  return parts[parts.length - 1] || explicit;
}

/**
 * Heavy pipeline used when an upload transitions to "done":
 * - Parse CSV
 * - Create/merge Targets
 * - Run thesis scoring
 * - Persist Upload + Targets
 *
 * This is factored out so we can reuse it from both the normal updateUpload
 * controller (when the client sends processingResults) and from a backend
 * background job that runs Python processing on the stored fileContent.
 */
async function createTargetsFromCsvAndProcessingResults(userId, id, upload, updates) {
  // Step 1: Parse CSV to get ALL companies
  const csvContent = upload.fileContent || '';
  const allCompanies = parseCSV(csvContent);

  if (allCompanies.length === 0) {
    console.log(`No companies found in CSV for upload ${id}`);
    // Still persist basic upload updates so status/processingResults are saved
    const updatedNoCompanies = await Upload.findOneAndUpdate(
      { _id: id, user: userId },
      updates,
      { new: true, runValidators: true }
    );
    return updatedNoCompanies;
  }

  // Step 2: Create targets for ALL companies from CSV (filter out invalid names)
  const csvTargets = allCompanies
    .filter((company) => {
      const name = (company.name || '').trim();
      return name && name.toLowerCase() !== 'unknown company' && name.length > 0;
    })
    .map((company) => {
      return companyToTarget(company, userId, id);
    });

  // Step 3: If we have processing results, merge scraped data into matching targets
  const processingResults = Array.isArray(updates.processingResults)
    ? updates.processingResults
    : Array.isArray(upload.processingResults)
      ? upload.processingResults
      : [];

  if (processingResults.length > 0) {
    // Create a map of scraped data by normalized company name (filter out "Unknown Company")
    const scrapedMap = new Map();
    processingResults.forEach((result) => {
      // Python script may return 'company', 'name', or 'company_name'
      const name = result.company || result.name || result.company_name;
      if (name && name.trim().toLowerCase() !== 'unknown company') {
        scrapedMap.set(normalizeName(name), result);
      }
    });

    // Merge scraped data into CSV targets
    let matchedCount = 0;
    csvTargets.forEach((target) => {
      const normalizedName = normalizeName(target.name);
      const scraped = scrapedMap.get(normalizedName);

      if (scraped) {
        matchedCount++;
        // Merge scraped data - prefer scraped values but keep CSV values as fallback
        // For industry: try scraped data first, then infer from description/products if missing
        let industry = scraped.industry || scraped.sector || target.industry;
        if (!industry) {
          // Infer from description, products, or summary
          const textToAnalyze =
            scraped.description || scraped.summary || scraped.products || target.description || '';
          industry = inferIndustryFromText(textToAnalyze);
        }
        target.industry = industry || target.industry || 'Uncategorized';

        target.location = scraped.location || scraped.city || target.location;
        target.headcount = scraped.headcount || scraped.employees || target.headcount;
        target.score = scraped.score || scraped.fit_score || target.score;
        target.description = scraped.description || scraped.summary || target.description;
        target.website = scraped.website || scraped.url || target.website || '';
        target.revenue = scraped.revenue || scraped.revenue_range || target.revenue || '';
        target.ebitda = resolveCompanyEbitda(target, scraped);
        target.scrapedData = scraped; // Store full scraped data object
      } else {
        // Even if no scraped data matched, try to infer industry from target's description
        if (!target.industry || target.industry === 'Uncategorized') {
          const inferred = inferIndustryFromText(target.description || '');
          if (inferred) {
            target.industry = inferred;
          }
        }
      }
    });
    // Ensure every company has an EBITDA value (explicit or estimated from headcount) before scoring/persisting.
    csvTargets.forEach((target) => {
      target.ebitda = resolveCompanyEbitda(target, target.scrapedData || {});
    });
    console.log(
      `Matched ${matchedCount} of ${processingResults.length} scraped results to CSV targets`
    );
  }

  // Also backfill EBITDA when we only have CSV/headcount and no scraped matches.
  csvTargets.forEach((target) => {
    target.ebitda = resolveCompanyEbitda(target, target.scrapedData || {});
  });

  // Step 3b: Run thesis-based scoring if user has a thesis
  try {
    const dashboard = await Dashboard.findOne({ user: userId, name: 'default' });
    const thesisText = dashboard?.thesis?.trim();
    if (thesisText && csvTargets.length > 0) {
      const thesisCsv = await thesisToCsv(thesisText);
      let customWeights = {};
      try {
        customWeights = await thesisToCustomWeights(thesisText);
      } catch (weightErr) {
        console.warn('Upload scoring custom weights skipped:', weightErr?.message || weightErr);
        customWeights = {};
      }
      const companiesForScoring = csvTargets.map((t) => ({
        name: t.name,
        industry: t.industry,
        description: t.description,
        website: t.website,
        revenue: t.revenue,
        ...(t.scrapedData || {}),
        country: resolveCompanyCountry(t, t.scrapedData || {}),
        // Keep this after scrapedData spread so fallback is not overwritten by empty scraped values.
        ebitda: resolveCompanyEbitda(t, t.scrapedData || {}),
      }));
      const scores = await runScoring(thesisCsv, companiesForScoring, { customWeights });
      const scoresByNorm = Object.fromEntries(
        Object.entries(scores).map(([k, v]) => [normalizeName(k), v])
      );
      csvTargets.forEach((t) => {
        const score = scores[t.name] ?? scoresByNorm[normalizeName(t.name)];
        if (score != null) t.score = Math.round(Math.max(0, Math.min(100, score)));
      });
      if (processingResults.length > 0) {
        processingResults.forEach((r) => {
          const name = r.company || r.name || r.company_name;
          const score = scores[name] ?? (name ? scoresByNorm[normalizeName(name)] : null);
          if (score != null) r.score = Math.round(Math.max(0, Math.min(100, score)));
        });
        updates.processingResults = processingResults;
      }
      console.log(`Applied thesis-based scores to ${csvTargets.length} companies`);
    }
  } catch (scoringErr) {
    console.warn('Thesis scoring skipped:', scoringErr.message);
  }

  // Step 4: Sort by score and mark top 3 as featured
  csvTargets.sort((a, b) => (b.score || 0) - (a.score || 0));
  csvTargets.slice(0, 3).forEach((target) => {
    target.featured = true;
  });

  // Step 5: Filter out any targets with invalid names and check for duplicates
  const validTargets = csvTargets.filter((target) => {
    const name = (target.name || '').trim();
    return name && name.toLowerCase() !== 'unknown company' && name.length > 0;
  });

  // Step 6: Check for duplicates by name + userId (across all uploads for this user)
  // This prevents the same company from being added multiple times from different uploads
  const existingTargetNames = new Set();
  const existingTargetsByUser = await Target.find({ userId });
  existingTargetsByUser.forEach((t) => {
    existingTargetNames.add(normalizeName(t.name));
  });

  const newTargets = validTargets.filter((target) => {
    const normalizedName = normalizeName(target.name);
    return !existingTargetNames.has(normalizeName(target.name)) && !existingTargetNames.has(normalizedName);
  });

  if (newTargets.length < validTargets.length) {
    const skippedCount = validTargets.length - newTargets.length;
    console.log(`Skipped ${skippedCount} duplicate target(s) that already exist for this user`);
  }

  // Step 7: Persist upload first so "See results" and targets show up even if thesis scoring restarts the server
  const updated = await Upload.findOneAndUpdate(
    { _id: id, user: userId },
    updates,
    { new: true, runValidators: true }
  );

  // Step 8: Create Target entries
  if (newTargets.length > 0) {
    await Target.insertMany(newTargets);
    console.log(
      `Created ${newTargets.length} targets from upload ${id} (${processingResults?.length || 0} with scraped data)`
    );
  } else {
    console.log(
      `No new targets to create from upload ${id} (all were duplicates or filtered out)`
    );
  }

  // Step 9: Run thesis scoring in background (pip install can trigger nodemon restart; upload + targets already saved)
  setImmediate(() => {
    runThesisScoringInBackground(userId, id, updates.processingResults ?? processingResults, csvTargets).catch(
      (err) => {
        console.warn('Thesis scoring (background):', err?.message || err);
      }
    );
  });

  return updated;
}

/**
 * Run thesis-based scoring in the background and update Target scores and upload processingResults.
 * Does not block the request; safe to run after pip install (nodemon may restart).
 */
async function runThesisScoringInBackground(userId, uploadId, processingResults, csvTargets) {
  if (!csvTargets?.length) return;
  const dashboard = await Dashboard.findOne({ user: userId, name: 'default' });
  const thesisText = dashboard?.thesis?.trim();
  if (!thesisText) return;
  const thesisCsv = await thesisToCsv(thesisText);
  let customWeights = {};
  try {
    customWeights = await thesisToCustomWeights(thesisText);
  } catch (weightErr) {
    console.warn('Upload scoring (background) custom weights skipped:', weightErr?.message || weightErr);
    customWeights = {};
  }
  const companiesForScoring = csvTargets.map((t) => ({
    name: t.name,
    industry: t.industry,
    description: t.description,
    website: t.website,
    revenue: t.revenue,
    ...(t.scrapedData || {}),
    country: resolveCompanyCountry(t, t.scrapedData || {}),
    // Keep this after scrapedData spread so fallback is not overwritten by empty scraped values.
    ebitda: resolveCompanyEbitda(t, t.scrapedData || {}),
  }));
  const scores = await runScoring(thesisCsv, companiesForScoring, { customWeights });
  const scoresByNorm = Object.fromEntries(
    Object.entries(scores).map(([k, v]) => [normalizeName(k), v])
  );
  const pr = Array.isArray(processingResults) ? processingResults : [];
  for (const r of pr) {
    const name = r.company || r.name || r.company_name;
    const score = name ? (scores[name] ?? scoresByNorm[normalizeName(name)]) : null;
    if (score != null) r.score = Math.round(Math.max(0, Math.min(100, score)));
  }
  const bulkUpdates = csvTargets.map((t) => {
    const score = scores[t.name] ?? scoresByNorm[normalizeName(t.name)];
    const rounded = score != null ? Math.round(Math.max(0, Math.min(100, score))) : null;
    return rounded != null
      ? { updateOne: { filter: { userId, uploadId, name: t.name }, update: { $set: { score: rounded } } } }
      : null;
  }).filter(Boolean);
  if (bulkUpdates.length > 0) {
    await Target.bulkWrite(bulkUpdates);
  }
  if (pr.length > 0) {
    await Upload.findOneAndUpdate(
      { _id: uploadId, user: userId },
      { $set: { processingResults: pr } },
      { runValidators: true }
    );
  }
  console.log(`Applied thesis-based scores (background) to ${csvTargets.length} companies for upload ${uploadId}`);
}

export async function updateUpload(req, res, next) {
  try {
    assertDBConnected();
    const { userId, id } = req.params;
    const updates = req.body || {};
    
    const upload = await Upload.findOne({ _id: id, user: userId });
    if (!upload) return res.status(404).json({ message: 'Upload not found' });
    
    // If client sent non-array processingResults, keep existing so we don't overwrite with bad data
    if (updates.processingResults !== undefined && !Array.isArray(updates.processingResults)) {
      updates.processingResults = upload.processingResults;
    }
    
    // Check if status is being changed to "done" and we have processing results
    const wasStatusChangedToDone = updates.status === 'done' && upload.status !== 'done';
    const hasProcessingResults = updates.processingResults || upload.processingResults;
    
    // If status is being set to "done", create targets from CSV and merge scraped data
    if (wasStatusChangedToDone) {
      try {
        // Check if targets already exist for this upload to prevent duplicates
        const existingTargets = await Target.find({ userId, uploadId: id });
        if (existingTargets.length > 0) {
          console.log(`Targets already exist for upload ${id} (${existingTargets.length} targets). Skipping creation to prevent duplicates.`);
        } else {
          // Step 1: Parse CSV to get ALL companies
          const csvContent = upload.fileContent || '';
          const allCompanies = parseCSV(csvContent);
          
          if (allCompanies.length === 0) {
            console.log(`No companies found in CSV for upload ${id}`);
          } else {
            // Step 2: Create targets for ALL companies from CSV (filter out invalid names)
            const csvTargets = allCompanies
              .filter(company => {
                const name = (company.name || '').trim();
                return name && name.toLowerCase() !== 'unknown company' && name.length > 0;
              })
              .map(company => {
                return companyToTarget(company, userId, id);
              });
            
            // Step 3: If we have processing results, merge scraped data into matching targets
            const processingResults = Array.isArray(updates.processingResults)
              ? updates.processingResults
              : Array.isArray(upload.processingResults)
                ? upload.processingResults
                : [];
            if (processingResults.length > 0) {
              // Create a map of scraped data by normalized company name (filter out "Unknown Company")
              const scrapedMap = new Map();
              processingResults.forEach(result => {
                // Python script may return 'company', 'name', or 'company_name'
                const name = result.company || result.name || result.company_name;
                if (name && name.trim().toLowerCase() !== 'unknown company') {
                  scrapedMap.set(normalizeName(name), result);
                }
              });
              
              // Merge scraped data into CSV targets
              let matchedCount = 0;
              csvTargets.forEach(target => {
                const normalizedName = normalizeName(target.name);
                const scraped = scrapedMap.get(normalizedName);
                
                if (scraped) {
                  matchedCount++;
                  // Merge scraped data - prefer scraped values but keep CSV values as fallback
                  // For industry: try scraped data first, then infer from description/products if missing
                  let industry = scraped.industry || scraped.sector || target.industry;
                  if (!industry) {
                    // Infer from description, products, or summary
                    const textToAnalyze = scraped.description || scraped.summary || scraped.products || target.description || '';
                    industry = inferIndustryFromText(textToAnalyze);
                  }
                  target.industry = industry || target.industry || 'Uncategorized';
                  
                  target.location = scraped.location || scraped.city || target.location;
                  target.headcount = scraped.headcount || scraped.employees || target.headcount;
                  target.score = scraped.score || scraped.fit_score || target.score;
                  target.description = scraped.description || scraped.summary || target.description;
                  target.website = scraped.website || scraped.url || target.website || '';
                  target.revenue = scraped.revenue || scraped.revenue_range || target.revenue || '';
                  target.ebitda = resolveCompanyEbitda(target, scraped);
                  target.scrapedData = scraped; // Store full scraped data object
                } else {
                  // Even if no scraped data matched, try to infer industry from target's description
                  if (!target.industry || target.industry === 'Uncategorized') {
                    const inferred = inferIndustryFromText(target.description || '');
                    if (inferred) {
                      target.industry = inferred;
                    }
                  }
                }
              });
              // Ensure every company has an EBITDA value (explicit or estimated from headcount) before scoring/persisting.
              csvTargets.forEach((target) => {
                target.ebitda = resolveCompanyEbitda(target, target.scrapedData || {});
              });
              console.log(`Matched ${matchedCount} of ${processingResults.length} scraped results to CSV targets`);
            }
            // Also backfill EBITDA when we only have CSV/headcount and no scraped matches.
            csvTargets.forEach((target) => {
              target.ebitda = resolveCompanyEbitda(target, target.scrapedData || {});
            });

            // Step 3b: Run thesis-based scoring if user has a thesis
            try {
              const dashboard = await Dashboard.findOne({ user: userId, name: 'default' });
              const thesisText = dashboard?.thesis?.trim();
              if (thesisText && csvTargets.length > 0) {
                const thesisCsv = await thesisToCsv(thesisText);
                let customWeights = {};
                try {
                  customWeights = await thesisToCustomWeights(thesisText);
                } catch (weightErr) {
                  console.warn('Upload scoring custom weights skipped:', weightErr?.message || weightErr);
                  customWeights = {};
                }
                const companiesForScoring = csvTargets.map((t) => ({
                  name: t.name,
                  industry: t.industry,
                  description: t.description,
                  website: t.website,
                  revenue: t.revenue,
                  ...(t.scrapedData || {}),
                  country: resolveCompanyCountry(t, t.scrapedData || {}),
                  // Keep this after scrapedData spread so fallback is not overwritten by empty scraped values.
                  ebitda: resolveCompanyEbitda(t, t.scrapedData || {}),
                }));
                const scores = await runScoring(thesisCsv, companiesForScoring, { customWeights });
                const scoresByNorm = Object.fromEntries(
                  Object.entries(scores).map(([k, v]) => [normalizeName(k), v])
                );
                csvTargets.forEach((t) => {
                  const score = scores[t.name] ?? scoresByNorm[normalizeName(t.name)];
                  if (score != null) t.score = Math.round(Math.max(0, Math.min(100, score)));
                });
                if (processingResults.length > 0) {
                  processingResults.forEach((r) => {
                    const name = r.company || r.name || r.company_name;
                    const score = scores[name] ?? (name ? scoresByNorm[normalizeName(name)] : null);
                    if (score != null) r.score = Math.round(Math.max(0, Math.min(100, score)));
                  });
                  updates.processingResults = processingResults;
                }
                console.log(`Applied thesis-based scores to ${csvTargets.length} companies`);
              }
            } catch (scoringErr) {
              console.warn('Thesis scoring skipped:', scoringErr.message);
            }

            // Step 4: Sort by score and mark top 3 as featured
            csvTargets.sort((a, b) => (b.score || 0) - (a.score || 0));
            csvTargets.slice(0, 3).forEach(target => {
              target.featured = true;
            });
            
            // Step 5: Filter out any targets with invalid names and check for duplicates
            const validTargets = csvTargets.filter(target => {
              const name = (target.name || '').trim();
              return name && name.toLowerCase() !== 'unknown company' && name.length > 0;
            });
            
            // Step 6: Check for duplicates by name + userId (across all uploads for this user)
            // This prevents the same company from being added multiple times from different uploads
            const existingTargetNames = new Set();
            const existingTargetsByUser = await Target.find({ userId });
            existingTargetsByUser.forEach(t => {
              existingTargetNames.add(normalizeName(t.name));
            });
            
            const newTargets = validTargets.filter(target => {
              const normalizedName = normalizeName(target.name);
              return !existingTargetNames.has(normalizedName);
            });
            
            if (newTargets.length < validTargets.length) {
              const skippedCount = validTargets.length - newTargets.length;
              console.log(`Skipped ${skippedCount} duplicate target(s) that already exist for this user`);
            }
            
            // Step 7: Persist upload first so "See results" and targets show up even if thesis scoring restarts the server
            const updated = await Upload.findOneAndUpdate(
              { _id: id, user: userId },
              updates,
              { new: true, runValidators: true }
            );
            // Step 8: Create Target entries
            if (newTargets.length > 0) {
              await Target.insertMany(newTargets);
              console.log(`Created ${newTargets.length} targets from upload ${id} (${processingResults?.length || 0} with scraped data)`);
            } else {
              console.log(`No new targets to create from upload ${id} (all were duplicates or filtered out)`);
            }
            // Step 9: Run thesis scoring in background (pip install can trigger nodemon restart; upload + targets already saved)
            setImmediate(() => {
              runThesisScoringInBackground(userId, id, updates.processingResults ?? processingResults, csvTargets).catch((err) => {
                console.warn('Thesis scoring (background):', err?.message || err);
              });
            });
            return res.json(updated);
          }
        }
      } catch (targetError) {
        console.error('Error creating targets from CSV and processing results:', targetError);
        // Continue with status update even if target creation fails
      }
    }
    
    const updated = await Upload.findOneAndUpdate(
      { _id: id, user: userId },
      updates,
      { new: true, runValidators: true }
    );
    
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

/**
 * Start processing an upload in the background.
 * - Quick 202 response to client
 * - Heavy CSV + crawling + LLM work happens on the server, using stored fileContent
 *   so the browser can be closed or the page navigated away.
 */
export async function startUploadProcessing(req, res, next) {
  try {
    assertDBConnected();
    const { userId, id } = req.params;
    const options = (req.body && req.body.options) || {};

    const upload = await Upload.findOne({ _id: id, user: userId });
    if (!upload) {
      return res.status(404).json({ message: 'Upload not found' });
    }
    if (!upload.fileContent) {
      return res.status(400).json({ message: 'Upload has no fileContent to process' });
    }

    // If already processing or done, don't start another job
    if (upload.status === 'processing' || upload.status === 'done') {
      return res.status(200).json({ started: false, status: upload.status });
    }

    // Mark as processing
    await Upload.updateOne(
      { _id: id, user: userId },
      { $set: { status: 'processing', processingResults: [] } }
    );

    // Immediately respond so the client is free to navigate/close
    res.status(202).json({ started: true });

    // Fire-and-forget background job
    setImmediate(async () => {
      try {
        console.log(`Starting background processing for upload ${id}`);
        // Ensure base Targets exist immediately (so companies never "go missing" if the worker restarts).
        // Then update each Target as Python results stream in.
        const freshUpload = await Upload.findOne({ _id: id, user: userId });
        const baseUpload = freshUpload || upload;

        try {
          const existingTargets = await Target.find({ userId, uploadId: id }).limit(1);
          if (!existingTargets?.length) {
            const csvContent = baseUpload.fileContent || '';
            const allCompanies = parseCSV(csvContent);
            const csvTargets = allCompanies
              .filter((company) => {
                const name = (company.name || '').trim();
                return name && name.toLowerCase() !== 'unknown company';
              })
              .map((company) => companyToTarget(company, userId, id));

            // Deduplicate against all existing targets for this user
            const existingTargetNames = new Set();
            const existingTargetsByUser = await Target.find({ userId }).select('name').lean();
            existingTargetsByUser.forEach((t) => existingTargetNames.add(normalizeName(t.name)));

            const newTargets = csvTargets.filter((t) => !existingTargetNames.has(normalizeName(t.name)));
            if (newTargets.length > 0) {
              await Target.insertMany(newTargets);
              console.log(`Created ${newTargets.length} base target(s) for upload ${id} before crawling`);
            }
          }
        } catch (baseErr) {
          console.warn('Base target creation skipped:', baseErr?.message || baseErr);
        }

        // Stream updates as each company finishes
        const streamedResults = [];
        const result = await processCSVWithPython(baseUpload.fileContent || '', {
          limit: options.limit ?? 250,
          maxPages: options.maxPages ?? 5,
          maxDepth: options.maxDepth ?? 1,
          delay: options.delay ?? 0.01,
          renderJs: options.renderJs !== false,
          llmMaxTokens: options.llmMaxTokens ?? 800,
          llmContextChars: options.llmContextChars ?? 12000,
          onResult: async (r) => {
            try {
              if (!r || typeof r !== 'object') return;
              const name = (r.company || r.name || r.company_name || '').toString().trim();
              if (!name || name.toLowerCase() === 'unknown company') return;

              // Update / upsert target with scraped result.
              const industry = r.industry || r.sector || 'Uncategorized';
              const location = r.location || r.city || '';
              const headcount = r.headcount || r.employees || 0;
              const website = r.website || r.url || '';
              const description = r.description || r.summary || r.products || '';
              const revenue = r.revenue || r.revenue_range || '';
              const score = r.score || r.fit_score;
              const ebitda = resolveCompanyEbitda(
                { headcount, ebitda: '' },
                r
              );

              await Target.updateOne(
                { userId, uploadId: id, name },
                {
                  $setOnInsert: {
                    userId,
                    uploadId: id,
                    name,
                    stage: null,
                    featured: false,
                  },
                  $set: {
                    industry,
                    location,
                    headcount,
                    website,
                    description,
                    revenue,
                    ebitda,
                    scrapedData: r,
                    ...(score != null ? { score: Math.round(Math.max(0, Math.min(100, Number(score)))) } : {}),
                  },
                },
                { upsert: true }
              );

              streamedResults.push(r);

              // Persist partial results so UploadResults can show something even if the worker is interrupted.
              await Upload.updateOne(
                { _id: id, user: userId },
                { $push: { processingResults: r } }
              );
            } catch (streamErr) {
              console.warn('Stream result persistence failed:', streamErr?.message || streamErr);
            }
          },
        });

        const processingResults = Array.isArray(result?.results) ? result.results : streamedResults;

        // Mark upload done and store the final results array (overwrites any partial pushes, avoids duplicates).
        await Upload.updateOne(
          { _id: id, user: userId },
          { $set: { status: 'done', processingResults } }
        );

        // Featured targets: mark top 3 (best effort, uses current scores).
        try {
          const top = await Target.find({ userId, uploadId: id, stage: null })
            .sort({ score: -1, createdAt: -1 })
            .limit(3)
            .select('_id')
            .lean();
          const topIds = top.map((t) => t._id);
          if (topIds.length > 0) {
            await Target.updateMany({ userId, uploadId: id }, { $set: { featured: false } });
            await Target.updateMany({ userId, uploadId: id, _id: { $in: topIds } }, { $set: { featured: true } });
          }
        } catch (featErr) {
          console.warn('Featured targets update skipped:', featErr?.message || featErr);
        }

        console.log(`Background processing complete for upload ${id}`);
      } catch (err) {
        console.error(`Background processing failed for upload ${id}:`, err);
        // Reset status so user can retry
        try {
          await Upload.updateOne(
            { _id: id, user: userId },
            { $set: { status: 'uploaded' } }
          );
        } catch (updateErr) {
          console.error('Failed to reset upload status after background error:', updateErr);
        }
      }
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteUpload(req, res, next) {
  try {
    assertDBConnected();
    const { userId, id } = req.params;
    
    const upload = await Upload.findOne({ _id: id, user: userId });
    if (!upload) return res.status(404).json({ message: 'Upload not found' });
    
    // Delete all targets associated with this upload
    const conditions = [{ uploadId: id }];

    if (Array.isArray(upload.processingResults) && upload.processingResults.length > 0) {
      const names = upload.processingResults
        .map((r) => r?.name || r?.company_name)
        .filter(Boolean);
      
      if (names.length > 0) {
        conditions.push({ name: { $in: names } });
      }
    }

    // Fallback to upload name if we have nothing else
    if (conditions.length === 0 && upload.name) {
      conditions.push({ name: upload.name });
    }

    const deleteTargetsResult = await Target.deleteMany({ 
      userId: userId, 
      $or: conditions,
    });
    console.log(`Deleted ${deleteTargetsResult.deletedCount} targets from upload ${id}`);
    
    // Delete the upload
    await Upload.findOneAndDelete({ _id: id, user: userId });
    
    res.json({ 
      message: 'Upload and associated targets deleted successfully',
      targetsDeleted: deleteTargetsResult.deletedCount 
    });
  } catch (err) {
    next(err);
  }
}

export async function downloadUpload(req, res, next) {
  try {
    assertDBConnected();
    const { userId, id } = req.params;
    const upload = await Upload.findOne({ _id: id, user: userId });
    if (!upload) return res.status(404).json({ message: 'Upload not found' });

    // Prefer exporting analyzed results for this upload (targets or processingResults).
    const targets = await Target.find({ userId, uploadId: id }).lean();

    function csvEscape(value) {
      if (value == null) return '';
      const s = String(value);
      if (!/[",\n]/.test(s)) return s;
      return `"${s.replace(/"/g, '""')}"`;
    }

    function extractContacts(scrapedData) {
      if (!scrapedData) return [];
      let raw = scrapedData.Apollo_Contacts;
      if (!raw) return [];
      let arr = [];
      try {
        if (typeof raw === 'string') {
          arr = JSON.parse(raw);
        } else if (Array.isArray(raw)) {
          arr = raw;
        }
      } catch {
        return [];
      }
      if (!Array.isArray(arr)) return [];
      return arr
        .filter((c) => c && typeof c === 'object')
        .map((c) => {
          const first = (c.first_name || '').trim();
          const last = (c.last_name || '').trim();
          const name = [first, last].filter(Boolean).join(' ').trim() || first || last || '';
          return {
            name,
            title: (c.title || '').trim(),
            email: (c.email || '').trim(),
          };
        })
        .filter((c) => c.name || c.title || c.email);
    }

    const rows = [];
    let maxContacts = 0;

    // Helper to push a row and track max contact count
    function addRow({ companyName, geography, industry, score, ebitdaEstimate, description, contacts }) {
      if (contacts && contacts.length > maxContacts) {
        maxContacts = contacts.length;
      }
      rows.push({
        companyName,
        geography,
        industry,
        score,
        ebitdaEstimate,
        description,
        contacts: contacts || [],
      });
    }

    // First choice: use Targets (normalized data including scrapedData)
    if (Array.isArray(targets) && targets.length > 0) {
      for (const t of targets) {
        const scraped = t.scrapedData || {};
        const companyName =
          firstNonEmpty(
            t.name,
            scraped.company,
            scraped.company_name,
            scraped.name
          ) || 'Unknown Company';

        const geography = firstNonEmpty(
          t.location,
          scraped.location,
          scraped.city,
          resolveCompanyCountry(t, scraped)
        );

        const industry = firstNonEmpty(
          t.industry,
          scraped.industry,
          scraped.sector,
          'Uncategorized'
        );

        const scoreRaw = t.score ?? scraped.score ?? scraped.fit_score;
        const scoreNum =
          typeof scoreRaw === 'number'
            ? Math.round(Math.max(0, Math.min(100, scoreRaw)))
            : Number.isFinite(Number(scoreRaw))
            ? Math.round(Math.max(0, Math.min(100, Number(scoreRaw))))
            : '';

        const ebitdaEstimate = resolveCompanyEbitda(t, scraped);

        const description = firstNonEmpty(
          t.description,
          scraped.description,
          scraped.summary,
          scraped.products
        );

        const contacts = extractContacts(scraped);

        addRow({ companyName, geography, industry, score: scoreNum, ebitdaEstimate, description, contacts });
      }
    }

    // Second choice: if no targets but we have processingResults, build rows from raw results.
    if (rows.length === 0 && Array.isArray(upload.processingResults) && upload.processingResults.length > 0) {
      for (const r of upload.processingResults) {
        const scraped = r || {};
        const companyName =
          firstNonEmpty(
            scraped.company,
            scraped.name,
            scraped.company_name
          ) || 'Unknown Company';

        const geography = firstNonEmpty(
          scraped.location,
          scraped.city,
          resolveCompanyCountry({}, scraped)
        );

        const industry = firstNonEmpty(
          scraped.industry,
          scraped.sector,
          'Uncategorized'
        );

        const scoreRaw = scraped.score ?? scraped.fit_score;
        const scoreNum =
          typeof scoreRaw === 'number'
            ? Math.round(Math.max(0, Math.min(100, scoreRaw)))
            : Number.isFinite(Number(scoreRaw))
            ? Math.round(Math.max(0, Math.min(100, Number(scoreRaw))))
            : '';

        const ebitdaEstimate = resolveCompanyEbitda({}, scraped);

        const description = firstNonEmpty(
          scraped.description,
          scraped.summary,
          scraped.products
        );

        const contacts = extractContacts(scraped);

        addRow({ companyName, geography, industry, score: scoreNum, ebitdaEstimate, description, contacts });
      }
    }

    // If we still have no rows (no targets and no processingResults), fall back to original file content.
    if (rows.length === 0) {
      const content = upload.fileContent || '';
      const fileName = upload.originalFileName || `${upload.name || 'upload'}.csv`;
      res.setHeader('Content-Type', upload.contentType || 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      return res.send(content);
    }

    const baseHeaders = [
      'company_name',
      'geography',
      'industry',
      'fit_score',
      'ebitda_estimate',
      'company_description',
    ];

    const contactHeaders = [];
    for (let i = 1; i <= maxContacts; i++) {
      contactHeaders.push(`contact${i}_name`, `contact${i}_title`, `contact${i}_email`);
    }

    const headerLine = [...baseHeaders, ...contactHeaders].map(csvEscape).join(',');

    const csvLines = [headerLine];
    for (const row of rows) {
      const cols = [
        row.companyName,
        row.geography,
        row.industry,
        row.score,
        row.ebitdaEstimate,
        row.description,
      ];
      for (let i = 0; i < maxContacts; i++) {
        const c = row.contacts[i];
        if (c) {
          cols.push(c.name || '', c.title || '', c.email || '');
        } else {
          cols.push('', '', '');
        }
      }
      csvLines.push(cols.map(csvEscape).join(','));
    }

    const csvContent = csvLines.join('\n');
    const baseOriginalName = upload.originalFileName || `${upload.name || 'upload'}.csv`;
    const dotIndex = baseOriginalName.lastIndexOf('.');
    const fileName =
      dotIndex > 0
        ? `${baseOriginalName.slice(0, dotIndex)}_results${baseOriginalName.slice(dotIndex)}`
        : `${baseOriginalName}_results.csv`;
    res.setHeader('Content-Type', 'text/csv;charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return res.send(csvContent);
  } catch (err) {
    next(err);
  }
}


