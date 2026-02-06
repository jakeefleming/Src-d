#!/usr/bin/env python3
"""
Thesis-company matching algorithm.
Reads thesis CSV and companies JSON from stdin, outputs scores as JSON to stdout.
Only uses columns that exist in BOTH thesis and companies; ignores columns missing from companies.

Input (stdin): JSON with keys:
  - thesis_csv: str (CSV with header, one thesis row)
  - companies: list of dicts with name, and any of: industry, business_model,
    ebitda, revenue, ownership, country, revenue_characteristics, description, products, etc.

Output (stdout): JSON with key "scores": { "CompanyName": 85, ... } (0-100 scale)
"""

import sys
import json
import pandas as pd
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.preprocessing import MultiLabelBinarizer

# Industry synonyms/related terms for partial matching (Fix 4)
# When a company has one of these industries, we expand it with related terms
INDUSTRY_RELATED_TERMS = {
    "manufacturing": "manufacturing industrial production factory fabrication machinery equipment",
    "aerospace": "aerospace aviation aircraft flight defense military space",
    "defense": "defense military aerospace security government contractor weapons",
    "robotics": "robotics automation manufacturing technology machinery industrial",
    "cybersecurity": "cybersecurity security technology software defense protection",
    "technology": "technology software hardware computing digital innovation",
    "industrial": "industrial manufacturing machinery equipment production",
    "automotive": "automotive manufacturing vehicles transportation machinery",
    "healthcare": "healthcare medical life sciences pharmaceutical biotech",
    "software": "software technology computing digital saas applications",
    "electronics": "electronics technology hardware manufacturing components",
}

def expand_industry_text(industry):
    """Expand industry with related terms for partial matching."""
    if not industry or not isinstance(industry, str):
        return str(industry or "")
    industry_lower = industry.lower().strip()
    # Find matching related terms
    expansions = []
    for key, related in INDUSTRY_RELATED_TERMS.items():
        if key in industry_lower or industry_lower in key:
            expansions.append(related)
    if expansions:
        return f"{industry} {' '.join(expansions)}"
    return industry

# Column groups from algorithm - map to algorithm column names
ALGO_COLUMNS = {
    "num": ["EBITDA ($M)", "Revenue ($M)"],
    "ownership": ["Ownership type"],
    "country": ["HQ Country"],
    "industry_text": ["Industry / Sector"],
    "model_text": ["Business Model"],
    "desc_text": ["Description"],
    "revchar_text": ["Revenue Characteristics"],
}
# WEIGHTS = {
#     "num": 0.05,
#     "ownership": 0.05,
#     "country": 0.1,
#     "industry_text": 0.20,
#     "model_text": 0.25,
#     "desc_text": 0.25,
#     "revchar_text": 0.1,
# }

WEIGHTS = {
    "num": 0.05,
    "ownership": 0.05,
    "country": 0.05,
    "industry_text": 0.40,
    "model_text": 0.20,
    "desc_text": 0.20,
    "revchar_text": 0.05,
}

# MultiLabelBinarizer Class for handling categorical data
class MLBBinarizer(BaseEstimator, TransformerMixin):
    def __init__(self):
        self.mlb_ = MultiLabelBinarizer()

    def fit(self, X, y=None):
        x = np.asarray(X).ravel()
        self.mlb_.fit(x)
        return self

    def transform(self, X):
        x = np.asarray(X).ravel()
        return self.mlb_.transform(x)

# RangeToBounds Class for converting range strings like '5-25' to numeric; single numbers pass through.
class RangeToBounds(BaseEstimator, TransformerMixin):
    """Convert range strings like '5-25' to numeric; single numbers pass through."""

    def fit(self, X, y=None):
        return self

    def transform(self, X):
        X = pd.DataFrame(X).astype(str)
        result = []
        for col in X.columns:
            vals = []
            for v in X[col]:
                s = str(v).strip()
                if "-" in s and not s.startswith("-"):
                    parts = s.split("-", 1)
                    try:
                        lo = float(parts[0].strip())
                        hi = float(parts[1].strip())
                        vals.append((lo + hi) / 2)
                    except (ValueError, IndexError):
                        try:
                            vals.append(float(s.replace(",", "")))
                        except ValueError:
                            vals.append(np.nan)
                else:
                    try:
                        vals.append(float(s.replace(",", "")))
                    except ValueError:
                        vals.append(np.nan)
            result.append(np.array(vals).reshape(-1, 1))
        return np.hstack(result)


# _safe_str is a helper function to convert None or NaN to empty string.
def _safe_str(v):
    if v is None or (isinstance(v, float) and np.isnan(v)):
        return ""
    return str(v).strip()


def _thesis_has_content(val):
    """Return True if thesis has meaningful content for this cell (not empty/placeholder)."""
    if val is None or (isinstance(val, float) and np.isnan(val)):
        return False
    s = str(val).strip()
    if not s:
        return False
    # Common placeholders the AI might use when it has no info
    lower = s.lower()
    if lower in ("n/a", "na", "unknown", "none", "-", "tbd", "."):
        return False
    return True

# companies_to_dataframe converts companies list to dataframe with standardized column names.
def companies_to_dataframe(companies):
    """Convert companies list to dataframe with standardized column names."""
    rows = []
    for i, c in enumerate(companies):
        name = c.get("name") or c.get("company") or c.get("company_name") or f"Company {i+1}"
        desc = c.get("description") or c.get("summary") or c.get("products") or ""
        industry = c.get("industry") or c.get("industry_sector") or c.get("sector") or ""
        biz = c.get("business_model") or c.get("businessModel") or c.get("business") or ""
        revchar = c.get("revenue_characteristics") or c.get("Revenue Characteristics") or c.get("revenueCharacteristics") or ""
        ownership = c.get("ownership") or c.get("Ownership type") or c.get("ownershipType") or ""
        country = c.get("country") or c.get("location") or c.get("HQ Country") or c.get("hq_country") or ""
        ebitda = _safe_str(c.get("ebitda") or c.get("EBITDA ($M)") or c.get("ebitda_range") or "")
        revenue = _safe_str(c.get("revenue") or c.get("Revenue ($M)") or c.get("revenue_range") or "")
        
        # Combined profile: always non-empty so each company is discriminable
        # Include all available text for richer comparison
        profile_parts = [industry, biz, desc, revchar, name]
        if country:
            profile_parts.append(f"located in {country}")
        if ownership:
            profile_parts.append(f"{ownership} company")
        profile = " ".join(filter(None, profile_parts))
        
        rows.append({
            "ID": i + 1,
            "Company Name": name,
            "Website": c.get("website") or c.get("url") or "",
            "Industry / Sector": industry,
            "Business Model": biz,
            "EBITDA ($M)": ebitda,
            "Revenue ($M)": revenue,
            "Ownership type": ownership,  # Empty string if unknown (not "Unknown")
            "HQ Country": country,  # Empty string if unknown
            "Revenue Characteristics": revchar,
            "Description": desc if desc else profile,  # Use profile when description empty
            "_profile": profile,
        })
    return pd.DataFrame(rows)


def main():
    # Load input from stdin.
    inp = json.load(sys.stdin)
    thesis_csv = inp.get("thesis_csv", "")
    companies = inp.get("companies", [])

    # Debug: print raw thesis CSV input
    print("\n=== RAW THESIS CSV INPUT ===", file=sys.stderr)
    print(thesis_csv, file=sys.stderr)
    print("=== END THESIS CSV ===\n", file=sys.stderr)
    
    # Debug: print raw input for first company
    if companies:
        print("=== RAW INPUT: First company data ===", file=sys.stderr)
        for key, val in companies[0].items():
            print(f"  {key}: {repr(val)}", file=sys.stderr)

    # Check if thesis_csv and companies are provided.
    if not thesis_csv or not companies:
        print(json.dumps({"scores": {}, "error": "thesis_csv and companies required"}))
        sys.exit(1)

    # Read thesis CSV into dataframe.
    try:
        from io import StringIO
        thesis_df = pd.read_csv(StringIO(thesis_csv))
    except Exception as e:
        print(json.dumps({"scores": {}, "error": f"Invalid thesis CSV: {e}"}))
        sys.exit(1)

    # Debug: print thesis dataframe
    print("\n=== THESIS DATAFRAME ===", file=sys.stderr)
    print("Columns:", thesis_df.columns.tolist(), file=sys.stderr)
    if len(thesis_df) > 0:
        print("Values:", file=sys.stderr)
        for col in thesis_df.columns:
            print(f"  {col}: {repr(thesis_df.iloc[0][col])}", file=sys.stderr)
    
    # Convert companies list to dataframe with standardized column names.
    companies_df = companies_to_dataframe(companies)
    # Drop columns that are not needed.
    companies_df = companies_df.drop(columns=["Company Name", "Website", "_profile"], errors="ignore")

    # if not companies_df.empty:
    #     print("\nCompanies dataframe:")
    #     print(companies_df.head())
    #     print("\nCompanies dataframe columns:")
    #     print(companies_df.columns)
    # else:
    #     print("No companies dataframe")

    # Drop ID, Hold Period from thesis dataframe.
    for drop_col in ["Hold Period (Years)", "ID"]:
        if drop_col in thesis_df.columns:
            thesis_df = thesis_df.drop(columns=[drop_col])
    if "ID" in companies_df.columns:
        companies_df = companies_df.drop(columns=["ID"])

    # Track which columns the thesis has meaningful content for (used for weight boosting)
    thesis_row = thesis_df.iloc[0] if len(thesis_df) > 0 else pd.Series()
    thesis_informed_cols = {
        c for c in thesis_df.columns
        if _thesis_has_content(thesis_row.get(c, ""))
    }

    # Use ALL columns from companies_df, not just thesis-informed ones
    # This preserves rich company data for differentiation even when thesis doesn't specify criteria
    all_cols = sorted(set(companies_df.columns))
    
    # Add any thesis columns that might not be in companies (rare, but handle it)
    for c in thesis_df.columns:
        if c not in all_cols:
            all_cols.append(c)
    all_cols = sorted(all_cols)
    
    # Fill missing values with empty strings for columns that exist in one but not the other
    for c in all_cols:
        if c not in thesis_df.columns:
            thesis_df[c] = ""
        if c not in companies_df.columns:
            companies_df[c] = ""
    thesis_df = thesis_df[all_cols].copy()
    companies_df = companies_df[all_cols].copy()

    # Combine thesis and companies dataframes.
    combined = pd.concat([thesis_df, companies_df], ignore_index=True)
    combined.insert(0, "ID", range(len(combined)))

    # Debug: print dataframes
   #
    # Show Industry column specifically (uncomment to enable debug)
    # if "Industry / Sector" in combined.columns:
    #     print("\nIndustry / Sector column values:", file=sys.stderr)
    #     for i, val in enumerate(combined["Industry / Sector"].tolist()):
    #         label = "THESIS" if i == 0 else f"Company {i}"
    #         print(f"  {label}: {repr(val)}", file=sys.stderr)
    # else:
    #     print("\nWARNING: 'Industry / Sector' column NOT in combined dataframe!", file=sys.stderr)
    #     print("Available columns:", combined.columns.tolist(), file=sys.stderr)

    # Ensure Description is never empty – use combined profile for matching
    text_cols = [c for c in ["Industry / Sector", "Business Model", "Revenue Characteristics"] if c in combined.columns]
    if text_cols:
        # Fallback: use whatever columns exist in companies
        fallback = combined[text_cols].fillna("").astype(str).agg(" ".join, axis=1).str.strip()

        if "Description" in combined.columns:
            empty_desc = combined["Description"].fillna("").astype(str).str.strip() == ""
            combined.loc[empty_desc, "Description"] = fallback[empty_desc]
        
    # Ensure Description column exists and is never empty
    if "Description" not in combined.columns:
        combined["Description"] = "general"
    combined["Description"] = combined["Description"].fillna("").astype(str).replace("", "general")

    # Fix 4: Expand industry text with related terms for partial matching
    if "Industry / Sector" in combined.columns:
        combined["Industry / Sector Expanded"] = combined["Industry / Sector"].apply(expand_industry_text)
        # Debug: show expanded industry values (uncomment to enable)
        # for i, val in enumerate(combined["Industry / Sector Expanded"].head(3).tolist()):
        #     label = "THESIS" if i == 0 else f"Company {i}"
        #     print(f"  {label}: {val[:80]}..." if len(str(val)) > 80 else f"  {label}: {val}", file=sys.stderr)

    # Normalize ownership: "independent" = Founder-owned; family-owned
    if "Ownership type" in combined.columns:
        def _normalize_ownership(s):
            parts = [p.strip() for p in str(s or "").split(";") if p.strip()]
            out = []
            for p in parts:
                if p.lower() == "independent":
                    out.extend(["Founder-owned", "family-owned"])
                else:
                    out.append(p)
            return list(dict.fromkeys(out))  # dedupe preserving order
        combined["Ownership type"] = combined["Ownership type"].fillna("").astype(str).apply(
            lambda x: _normalize_ownership(x) if x.strip() else []
        )
    # Split HQ Country into lists (semicolon-separated)
    if "HQ Country" in combined.columns:
        combined["HQ Country"] = combined["HQ Country"].fillna("").astype(str).apply(
            lambda x: [s.strip() for s in x.split(";") if s.strip()] if x else []
        )

    # Build numeric pipeline for converting range strings to numeric and imputing missing values.
    numeric_pipe = Pipeline([
        ("range_to_bounds", RangeToBounds()),
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", StandardScaler()),
    ])

    total_weight = sum(WEIGHTS.values())
    weights = {k: v / total_weight for k, v in WEIGHTS.items()}

    # Build feature groups - only for columns present in combined
    feature_group_matrices = {}
    thesis_idx = 0

    # run_group is a helper function to run a feature group.
    def run_group(name, cols, gtype):
        if name not in weights:
            return
        available = [c for c in cols if c in combined.columns]
        if not available:
            return  # Skip - no columns from this group in data
        cols = available
        if gtype == "numeric":
            X = combined[cols]
            if X.empty or X.isna().all().all():
                return
            # Check if there's any numeric data after conversion
            # (values like "Private" will become NaN)
            trans = numeric_pipe
            try:
                mat = trans.fit_transform(X)
                # If all features were dropped by imputer, skip
                if mat.shape[1] == 0:
                    return
            except ValueError:
                # No valid numeric data - skip this group
                return
        elif gtype == "categorical":
            X = combined[cols[0]]
            # Skip if all values are empty lists
            non_empty = X.apply(lambda x: len(x) > 0 if isinstance(x, list) else bool(x))
            if not non_empty.any():
                return
            trans = MLBBinarizer()
            mat = trans.fit_transform(X)
            # Skip if binarizer produced 0 features (all empty)
            if mat.shape[1] == 0:
                return
        else:  # text
            X = combined[cols].fillna("").astype(str)
            if isinstance(X, pd.DataFrame) and X.shape[1] > 1:
                X = X.agg(" ".join, axis=1)
            elif isinstance(X, pd.DataFrame):
                X = X.iloc[:, 0]
            # Skip if all text is empty or whitespace-only
            if X.str.strip().eq("").all():
                return
            trans = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), min_df=1, max_features=2000)
            try:
                mat = trans.fit_transform(X)
            except ValueError:
                # Empty vocabulary (all stop words or empty) - skip this group
                return
        feature_group_matrices[name] = mat

    run_group("num", ["EBITDA ($M)", "Revenue ($M)"], "numeric")
    run_group("ownership", ["Ownership type"], "categorical")
    run_group("country", ["HQ Country"], "categorical")
    # Use expanded industry text for partial matching (Fix 4)
    industry_col = "Industry / Sector Expanded" if "Industry / Sector Expanded" in combined.columns else "Industry / Sector"
    run_group("industry_text", [industry_col], "text")
    run_group("model_text", ["Business Model"], "text")
    run_group("desc_text", ["Description"], "text")
    run_group("revchar_text", ["Revenue Characteristics"], "text")

    if not feature_group_matrices:
        # Fallback: use Description only if we have it
        if "Description" in combined.columns:
            X = combined["Description"].fillna("").astype(str)
            if not X.str.strip().eq("").all():
                trans = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), min_df=1, max_features=2000)
                try:
                    feature_group_matrices["desc_text"] = trans.fit_transform(X)
                    weights = {"desc_text": 1.0}
                except ValueError:
                    pass  # Empty vocabulary - can't use Description either

    # If still no feature groups, assign equal scores to all companies
    if not feature_group_matrices:
        company_names = [c.get("name") or c.get("company") or c.get("company_name") or f"Company {i+1}"
                        for i, c in enumerate(companies)]
       # scores = {name: 50.0 for name in company_names}  # Neutral score when no data to differentiate
        #print(json.dumps({"scores": scores}))
        sys.exit(0)

    n_samples = combined.shape[0]
    weighted_similarities = np.zeros(n_samples)
    # Use only groups that produce variance; redistribute skipped weights
    total_used_weight = 0.0
    used_weights = {}

    for group_name, group_matrix in feature_group_matrices.items():
        w = weights.get(group_name, 0)
        if w <= 0:
            continue
        
        thesis_grp = group_matrix[thesis_idx : thesis_idx + 1]
        grp_sim = cosine_similarity(group_matrix, thesis_grp).ravel()
        companies_grp_sim = grp_sim[1:]
        variance = companies_grp_sim.max() - companies_grp_sim.min()
        
        # If thesis has no content (all companies have ~0 similarity to thesis),
        # use inter-company comparison instead - compare to centroid of companies
        if variance < 1e-9 and companies_grp_sim.max() < 0.1:
            # Thesis field is empty - use centroid-based scoring for differentiation
            companies_matrix = group_matrix[1:]  # Exclude thesis row
            if companies_matrix.shape[0] > 1:
                # Compute centroid of all companies
                centroid = companies_matrix.mean(axis=0)
                if hasattr(centroid, 'A'):  # sparse matrix
                    centroid = centroid.A
                centroid = np.asarray(centroid).reshape(1, -1)
                # Compare each company to the centroid
                centroid_sim = cosine_similarity(companies_matrix, centroid).ravel()
                centroid_variance = centroid_sim.max() - centroid_sim.min()
                if centroid_variance > 1e-9:
                    # Normalize to 0-1 range and use as differentiation
                    norm_sim = (centroid_sim - centroid_sim.min()) / centroid_variance
                    # Add to weighted similarities (companies only, thesis gets 0)
                    grp_sim = np.concatenate([[0], norm_sim])
                    weighted_similarities += (w * 0.5) * grp_sim  # Half weight for centroid comparison
                    total_used_weight += w * 0.5
                    used_weights[group_name] = w * 0.5
                    continue
            continue  # Skip if can't compute centroid comparison
        
        if variance < 1e-9:
            continue  # Skip – no discriminative power
        
        weighted_similarities += w * grp_sim
        total_used_weight += w
        used_weights[group_name] = w

    # Debug: show which feature groups are being used
    # print(f"\n=== FEATURE GROUPS USED ===", file=sys.stderr)
    # print(f"Groups with matrices: {list(feature_group_matrices.keys())}", file=sys.stderr)
    # print(f"Groups actually used (with variance): {list(used_weights.keys())}", file=sys.stderr)
    # print(f"Total weight used: {total_used_weight:.2f}", file=sys.stderr)
    
    # Normalize if we skipped groups (so weights still sum to 1)
    if total_used_weight > 1e-9 and total_used_weight < 0.99:
        weighted_similarities /= total_used_weight

    predictions = weighted_similarities.ravel()
    companies_scores = predictions[1:].astype(float).copy()  # Exclude thesis (row 0)
    company_names = [c.get("name") or c.get("company") or c.get("company_name") or f"Company {i+1}"
                    for i, c in enumerate(companies)]

    # Tie-breaker: add tiny variance from data richness so identical scores get slight spread
    def _richness(c):
        vals = [
            c.get("industry") or c.get("sector"),
            c.get("description") or c.get("summary") or c.get("products"),
            c.get("business_model") or c.get("businessModel"),
            c.get("revenue"),
            c.get("ownership"),
            c.get("country") or c.get("location"),
        ]
        return sum(1 for v in vals if v and str(v).strip())
    richness = np.array([_richness(c) for c in companies], dtype=float)
    if richness.size > 0 and richness.max() > richness.min():
        rn = (richness - richness.min()) / (richness.max() - richness.min())
        companies_scores += 0.002 * rn

    # Debug: show raw scores before scaling (uncomment to enable)
    # print(f"\n=== RAW SCORES (before scaling) ===", file=sys.stderr)
    # for name, score in zip(company_names, companies_scores):
    #     print(f"  {name}: {score:.4f}", file=sys.stderr)
    # print(f"Min: {companies_scores.min():.4f}, Max: {companies_scores.max():.4f}", file=sys.stderr)
    
    # Scale to 0-100: use relative ranking when there's variance, else absolute similarity
    gamma = 0.6
    denom = companies_scores.max() - companies_scores.min()
    if denom > 1e-9:  # Meaningful variance – rank relative to best/worst in batch
        norm = (companies_scores - companies_scores.min()) / denom
        boosted = np.power(norm, gamma)

        # Option to just do normal scaling to 0-100
        scaled = 100 * boosted
        #scaled = 40 + 60 * boosted
    else:
        # All companies identical – use absolute similarity, cap at 85% (can't differentiate)
        raw_clipped = np.clip(companies_scores, 0, 1)
        boosted = np.power(raw_clipped, gamma)
        scaled = 40 + 45 * boosted  # Max 85% when indistinguishable
    scaled = np.clip(scaled, 0, 100)

    scores = {name: round(float(s), 1) for name, s in zip(company_names, scaled)}
    print(json.dumps({"scores": scores}))


if __name__ == "__main__":
    main()
