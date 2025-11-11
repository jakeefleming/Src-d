/**
 * Configuration for the company-to-preference scoring system.
 * Weights should sum to ~1.0, but the algorithm can normalize as needed.
 */
const scoringConfig = {
  weights: {
    industry: 0.3,
    location: 0.2,
    companySize: 0.25,
    techStack: 0.05,
    fundingStage: 0.2,
  },
  bonuses: {
    preferredCompany: 0.1,
    strategicPartner: 0.05,
  },
  penalties: {
    redFlag: -0.25,
    limitedData: -0.1,
  },
  normalization: {
    minScore: 0,
    targetMean: 50,
    maxScore: 100,
  },
  thresholds: {
    strongMatch: 75,
    mediumMatch: 55,
    weakMatch: 40,
  },
};

module.exports = scoringConfig;
