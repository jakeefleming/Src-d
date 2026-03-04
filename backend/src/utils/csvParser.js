/**
 * Infer industry from text (description, products, etc.)
 * @param {string} text - Text to analyze
 * @returns {string} Inferred industry or empty string
 */
export function inferIndustryFromText(text) {
  if (!text || typeof text !== 'string') return '';
  
  const textLower = text.toLowerCase();
  
  // Industry keyword mappings (order matters - more specific first)
  const industryPatterns = [
    { keywords: ['saas', 'software as a service', 'cloud software', 'enterprise software', 'application software'], industry: 'Software' },
    { keywords: ['fintech', 'financial technology', 'payment processing', 'banking software', 'trading platform', 'cryptocurrency', 'blockchain'], industry: 'Fintech' },
    { keywords: ['healthtech', 'health tech', 'medical device', 'healthcare software', 'electronic health records', 'ehr', 'telemedicine'], industry: 'Healthcare' },
    { keywords: ['edtech', 'education technology', 'learning management', 'online learning', 'educational software'], industry: 'EdTech' },
    { keywords: ['manufacturing', 'industrial equipment', 'machinery', 'factory automation', 'cnc'], industry: 'Manufacturing' },
    { keywords: ['energy', 'solar', 'wind power', 'renewable energy', 'oil and gas', 'utilities'], industry: 'Energy' },
    { keywords: ['retail', 'e-commerce', 'online store', 'marketplace', 'shopping platform'], industry: 'Retail' },
    { keywords: ['real estate', 'property management', 'real estate tech', 'proptech'], industry: 'Real Estate' },
    { keywords: ['logistics', 'supply chain', 'warehouse', 'shipping', 'transportation', 'freight'], industry: 'Logistics' },
    { keywords: ['marketing', 'advertising', 'digital marketing', 'crm', 'marketing automation'], industry: 'Marketing' },
    { keywords: ['cybersecurity', 'security software', 'data protection', 'network security'], industry: 'Cybersecurity' },
    { keywords: ['ai', 'artificial intelligence', 'machine learning', 'deep learning', 'neural network'], industry: 'AI/ML' },
    { keywords: ['biotech', 'biotechnology', 'pharmaceutical', 'drug development', 'life sciences'], industry: 'Biotech' },
    { keywords: ['food', 'restaurant', 'food service', 'food delivery', 'food tech'], industry: 'Food & Beverage' },
    { keywords: ['construction', 'building materials', 'construction software', 'project management software'], industry: 'Construction' },
    { keywords: ['automotive', 'car', 'vehicle', 'automotive technology'], industry: 'Automotive' },
    { keywords: ['telecommunications', 'telecom', 'wireless', '5g', 'network infrastructure'], industry: 'Telecommunications' },
    { keywords: ['media', 'entertainment', 'streaming', 'content platform', 'publishing'], industry: 'Media & Entertainment' },
    { keywords: ['consulting', 'professional services', 'business services'], industry: 'Professional Services' },
    { keywords: ['software', 'platform', 'application', 'app development', 'web development'], industry: 'Software' },
  ];
  
  // Check each pattern
  for (const pattern of industryPatterns) {
    if (pattern.keywords.some(keyword => textLower.includes(keyword))) {
      return pattern.industry;
    }
  }
  
  return '';
}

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
          if (
            // Typical company columns
            ((header.includes('company') && !header.includes('parent')) ||
              header === 'name' ||
              header.includes('firm') ||
              header.includes('organization') ||
              header === 'org')
          ) {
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
          } else if (header.includes('ebitda')) {
            company.ebitda = value;
          }
        }
      });

      // Fallback: if no name was inferred from headers, assume the first column is the company name.
      // This makes us more tolerant of unconventional header labels while still aligning with the Python script.
      if (!company.name && row[0]) {
        const fallbackName = row[0].trim();
        if (fallbackName) {
          company.name = fallbackName;
        }
      }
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

  // Infer industry from products, description, or other fields
  let industry = companyData.industry || '';
  if (!industry) {
    industry = inferIndustryFromText(
      companyData.products || companyData.description || ''
    );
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
    revenue: companyData.revenue || '',
    ebitda: companyData.ebitda || '',
    featured: false, // Will be set to true for top 3 by score
    stage: null, // Not in pipeline initially
  };
}

