import { processCSVWithPython } from '../utils/pythonService.js';

/**
 * Process CSV file with web crawling and LLM analysis
 * POST /api/process-csv
 * Body: { csvContent: string, options?: { limit, maxPages, maxDepth, delay, renderJs } }
 */
export async function processCSV(req, res, next) {
  try {
    const { csvContent, options = {} } = req.body;
    
    if (!csvContent) {
      return res.status(400).json({ 
        error: 'csvContent is required' 
      });
    }
    
    // Set default options with user-specified flags
    const processingOptions = {
      limit: options.limit ?? 250,
      maxPages: options.maxPages ?? 5,
      maxDepth: options.maxDepth ?? 1,
      delay: options.delay ?? 0.01,
      renderJs: options.renderJs !== false, // Default to true
      ...options,
    };
    
    console.log('Processing CSV with options:', processingOptions);
    
    // Process CSV (this may take a while)
    const result = await processCSVWithPython(csvContent, processingOptions);
    
    res.json({
      success: true,
      count: result.results.length,
      results: result.results,
      // Optionally include CSV output
      csvOutput: result.csvContent,
    });
  } catch (err) {
    console.error('CSV processing error:', err);
    res.status(500).json({
      error: 'CSV processing failed',
      message: err.message,
    });
  }
}

