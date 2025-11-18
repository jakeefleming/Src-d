/**
 * Parse CSV content and extract company information
 * @param {string} csvContent - Raw CSV file content
 * @returns {Array<Object>} Array of parsed company objects
 */
export function parseCSV(csvContent) {
  if (!csvContent || !csvContent.trim()) {
    return [];
  }

  const lines = csvContent.split('\n').map(line => line.trim()).filter(line => line);
  if (lines.length === 0) return [];

  // Try to detect header row
  const firstLine = lines[0].toLowerCase();
  const hasHeader = firstLine.includes('company') || firstLine.includes('url') || firstLine.includes(',');

  let startIndex = 0;
  let headers = null;

  if (hasHeader) {
    headers = lines[0].split(',').map(h => h.trim().toLowerCase().replace(/"/g, ''));
    startIndex = 1;
  }

  const companies = [];

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i];
    if (!line || line.trim() === '') continue;

    // Handle quoted fields that may contain commas
    const row = parseCSVLine(line);
    
    if (row.length === 0) continue;

    let company = {};

    if (headers) {
      // Map headers to fields
      headers.forEach((header, idx) => {
        const value = row[idx]?.trim() || '';
        if (value) {
          // Map common CSV column names to our model fields
          if (header.includes('company') && !header.includes('parent')) {
            company.name = value;
          } else if (header.includes('url') || header === 'website') {
            company.url = value;
          } else if (header.includes('product')) {
            company.products = value;
          } else if (header.includes('parent')) {
            company.parentCompany = value;
          } else if (header.includes('management')) {
            company.management = value;
          } else if (header.includes('employee') || header.includes('headcount')) {
            const num = parseInt(value.replace(/[^0-9]/g, ''), 10);
            if (!isNaN(num)) company.headcount = num;
          } else if (header.includes('location') || header.includes('city') || header.includes('address')) {
            company.location = value;
          } else if (header.includes('industry') || header.includes('sector')) {
            company.industry = value;
          } else if (header.includes('revenue') || header.includes('valuation')) {
            company.revenue = value;
          }
        }
      });
    } else {
      // No headers - assume simple format: name, url
      company.name = row[0]?.trim() || '';
      company.url = row[1]?.trim() || '';
    }

    // Only add if we have at least a name
    if (company.name) {
      companies.push(company);
    }
  }

  return companies;
}

/**
 * Parse a CSV line handling quoted fields
 * @param {string} line - CSV line
 * @returns {Array<string>} Array of field values
 */
function parseCSVLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        // Escaped quote
        current += '"';
        i++; // Skip next quote
      } else {
        // Toggle quote state
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      // Field separator
      fields.push(current);
      current = '';
    } else {
      current += char;
    }
  }

  // Add last field
  fields.push(current);

  return fields;
}

/**
 * Convert parsed company data to Target format
 * @param {Object} companyData - Parsed company data
 * @param {string} userId - User ID to associate with
 * @param {string} uploadId - Optional upload ID to associate with
 * @returns {Object} Target document data
 */
export function companyToTarget(companyData, userId, uploadId = null) {
  // Extract description from products or other fields
  const descriptionParts = [];
  if (companyData.products) {
    // Take first 200 chars of products as description
    const productsDesc = companyData.products.substring(0, 200).replace(/\n/g, ' ').trim();
    if (productsDesc) descriptionParts.push(productsDesc);
  }
  if (companyData.management) {
    const mgmtDesc = companyData.management.substring(0, 100).trim();
    if (mgmtDesc) descriptionParts.push(`Management: ${mgmtDesc}`);
  }

  // Calculate a mock fit score (0-100) based on available data
  let score = 50; // Base score
  if (companyData.headcount && companyData.headcount > 0) {
    // Prefer companies with headcount info (more complete data)
    score += 20;
  }
  if (companyData.products) score += 15;
  if (companyData.management) score += 10;
  if (companyData.location) score += 5;
  score = Math.min(100, score);

  // Infer industry from products or leave empty
  let industry = companyData.industry || '';
  if (!industry && companyData.products) {
    // Try to infer industry from products keywords
    const productsLower = companyData.products.toLowerCase();
    if (productsLower.includes('software') || productsLower.includes('saas') || productsLower.includes('platform')) {
      industry = 'Software';
    } else if (productsLower.includes('manufacturing') || productsLower.includes('machinery')) {
      industry = 'Manufacturing';
    } else if (productsLower.includes('health') || productsLower.includes('medical')) {
      industry = 'Healthcare';
    } else if (productsLower.includes('energy') || productsLower.includes('solar')) {
      industry = 'Energy';
    } else if (productsLower.includes('finance') || productsLower.includes('fintech')) {
      industry = 'Fintech';
    }
  }

  return {
    userId: userId,
    uploadId: uploadId,
    name: companyData.name,
    industry: industry || 'Uncategorized',
    location: companyData.location || '',
    headcount: companyData.headcount || 0,
    score: score,
    description: descriptionParts.join(' | ') || '',
    website: companyData.url || companyData.website || '',
    featured: false, // Will be set to true for top 3 by score
    stage: null, // Not in pipeline initially
  };
}

