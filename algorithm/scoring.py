#!/usr/bin/env python3
"""
Thesis-company matching algorithm with DYNAMIC WEIGHTS.

Weights are determined by which fields the thesis specifies:
- If thesis mentions industry and country → those get high weights
- If thesis doesn't mention revenue → revenue gets 0 weight

Input (stdin): JSON with keys:
  - thesis_csv: str (CSV with header, one thesis row)
  - companies: list of dicts with name, industry, description, etc.

Output (stdout): JSON with key "scores": { "CompanyName": 85, ... } (0-100 scale)
"""

import sys
import json
import re
import pandas as pd
import numpy as np
from scipy import sparse as sp
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.metrics.pairwise import cosine_similarity
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.preprocessing import MultiLabelBinarizer

# Industry synonyms/related terms for partial matching
INDUSTRY_RELATED_TERMS = {
    "manufacturing": "manufacturing industrial production factory fabrication machinery equipment",
    "aerospace": "aerospace aviation aircraft flight defense military space",
    "defense": "defense military aerospace security government contractor weapons armed forces",
    "robotics": "robotics automation manufacturing technology machinery industrial",
    "cybersecurity": "cybersecurity security technology software defense protection",
    "technology": "technology software hardware computing digital innovation tech",
    "industrial": "industrial manufacturing machinery equipment production",
    "automotive": "automotive manufacturing vehicles transportation machinery",
    "healthcare": "healthcare medical life sciences pharmaceutical biotech",
    "software": "software technology computing digital saas applications",
    "electronics": "electronics technology hardware manufacturing components",
    "saas": "saas software technology subscription recurring revenue cloud",
}

def expand_industry_text(industry):
    """Expand industry with related terms for partial matching."""
    if not industry or not isinstance(industry, str):
        return str(industry or "")
    industry_lower = industry.lower().strip()
    expansions = []
    for key, related in INDUSTRY_RELATED_TERMS.items():
        if key in industry_lower or industry_lower in key:
            expansions.append(related)
    if expansions:
        return f"{industry} {' '.join(expansions)}"
    return industry

# Feature group definitions
FEATURE_GROUPS = {
    "industry_text": {
        "columns": ["Industry / Sector"],
        "type": "text",
        "base_weight": 1.0,  # High base weight - industry is important
    },
    "country": {
        "columns": ["HQ Country"],
        "type": "categorical",
        "base_weight": 1.0,  # High base weight - geography is important
    },
    "desc_text": {
        "columns": ["Description"],
        "type": "text",
        "base_weight": 0.5,  # Medium weight
    },
    "model_text": {
        "columns": ["Business Model"],
        "type": "text",
        "base_weight": 0.7,
    },
    "ownership": {
        "columns": ["Ownership type"],
        "type": "categorical",
        "base_weight": 0.6,
    },
    "num": {
        "columns": ["EBITDA ($M)", "Revenue ($M)"],
        "type": "numeric",
        "base_weight": 0.4,
    },
    "revchar_text": {
        "columns": ["Revenue Characteristics"],
        "type": "text",
        "base_weight": 0.3,
    },
}


class MLBBinarizer(BaseEstimator, TransformerMixin):
    """MultiLabelBinarizer wrapper for sklearn pipeline."""
    def __init__(self):
        self.mlb_ = MultiLabelBinarizer()

    def fit(self, X, y=None):
        self.mlb_.fit(np.asarray(X).ravel())
        return self

    def transform(self, X):
        return self.mlb_.transform(np.asarray(X).ravel())


class RangeToBounds(BaseEstimator, TransformerMixin):
    """Convert range strings like '5-25' to low and high bounds (two columns per input column). Single values become (val, val)."""
    def fit(self, X, y=None):
        return self

    def transform(self, X):
        X = pd.DataFrame(X).astype(str)
        result = []
        for col in X.columns:
            lows, highs = [], []
            for v in X[col]:
                s = str(v).strip()
                if "-" in s and not s.startswith("-"):
                    parts = s.split("-", 1)
                    try:
                        lo, hi = float(parts[0].strip()), float(parts[1].strip())
                        lows.append(lo)
                        highs.append(hi)
                    except (ValueError, IndexError):
                        lows.append(np.nan)
                        highs.append(np.nan)
                else:
                    try:
                        val = float(s.replace(",", ""))
                        lows.append(val)
                        highs.append(val)
                    except ValueError:
                        lows.append(np.nan)
                        highs.append(np.nan)
            result.append(np.array(lows).reshape(-1, 1))
            result.append(np.array(highs).reshape(-1, 1))
        return np.hstack(result) if result else np.array([]).reshape(len(X), 0)


def _safe_str(v):
    """Convert None or NaN to empty string."""
    if v is None or (isinstance(v, float) and np.isnan(v)):
        return ""
    return str(v).strip()


def _has_content(val):
    """Return True if value has meaningful content."""
    if val is None:
        return False
    if isinstance(val, float) and np.isnan(val):
        return False
    try:
        if pd.isna(val):
            return False
    except (TypeError, ValueError):
        pass
    s = str(val).strip()
    if not s:
        return False
    if s.lower() in ("n/a", "na", "unknown", "none", "-", "tbd", ".", ""):
        return False
    return True


# US: treat these as the same country (for location matching only)
US_ALIASES = {
    "us", "u.s.", "usa", "u.s.a.",
    "america", "united states", "the united states of america",
}

# US state names and abbreviations -> recognize as "from the US" when only state is given
US_STATE_ABBR = {
    "al", "ak", "az", "ar", "ca", "co", "ct", "de", "dc", "fl", "ga",
    "hi", "id", "il", "in", "ia", "ks", "ky", "la", "me", "md", "ma",
    "mi", "mn", "ms", "mo", "mt", "ne", "nv", "nh", "nj", "nm", "ny",
    "nc", "nd", "oh", "ok", "or", "pa", "ri", "sc", "sd", "tn", "tx",
    "ut", "vt", "va", "wa", "wv", "wi", "wy",
}
US_STATE_NAMES = {
    "alabama", "alaska", "arizona", "arkansas", "california", "colorado",
    "connecticut", "delaware", "district of columbia", "florida", "georgia",
    "hawaii", "idaho", "illinois", "indiana", "iowa", "kansas", "kentucky",
    "louisiana", "maine", "maryland", "massachusetts", "michigan", "minnesota",
    "mississippi", "missouri", "montana", "nebraska", "nevada", "new hampshire",
    "new jersey", "new mexico", "new york", "north carolina", "north dakota",
    "ohio", "oklahoma", "oregon", "pennsylvania", "rhode island", "south carolina",
    "south dakota", "tennessee", "texas", "utah", "vermont", "virginia",
    "washington", "west virginia", "wisconsin", "wyoming",
}

# EU and Europe (for location matching: thesis "Europe" / "EU" matches companies in any of these)
EU_COUNTRIES = {
    "austria", "belgium", "bulgaria", "croatia", "cyprus", "czech republic",
    "czechia", "denmark", "estonia", "finland", "france", "germany", "greece",
    "hungary", "ireland", "italy", "latvia", "lithuania", "luxembourg", "malta",
    "netherlands", "poland", "portugal", "romania", "slovakia", "slovenia",
    "spain", "sweden",
}

EUROPE_COUNTRIES = EU_COUNTRIES | {
    "uk", "united kingdom", "great britain", "england", "scotland", "wales",
    "norway", "switzerland", "iceland",
}

REGION_ALIASES = {
    "europe": EUROPE_COUNTRIES,
    "eu": EU_COUNTRIES,
    "european union": EU_COUNTRIES,
    "north america": {"us", "usa", "united states", "canada", "mexico"},
    "apac": {"china", "japan", "korea", "south korea", "australia", "india", "singapore", "hong kong", "taiwan"},
    "asia pacific": {"china", "japan", "korea", "south korea", "australia", "india", "singapore", "hong kong", "taiwan"},
    "latam": {"brazil", "mexico", "argentina", "chile", "colombia", "peru"},
    "latin america": {"brazil", "mexico", "argentina", "chile", "colombia", "peru"},
}

# Extracts the country from a location string
def _extract_country_normalized(loc):
    """Return lowercase country part of location (e.g. 'Paris, France' -> 'france')."""
    if not loc:
        return ""
    s = str(loc).strip().lower()
    if "," in s:
        return s.split(",")[-1].strip()
    return s


def _location_means_us(loc):
    """True if location string is a US alias or a US state (so we treat it as from the US)."""
    if not loc:
        return False
    s = str(loc).strip().lower()
    if s in US_ALIASES:
        return True
    if s in US_STATE_ABBR or s in US_STATE_NAMES:
        return True
    # "City, ST" or "City, State Name" -> last part is state
    if "," in loc:
        last = loc.split(",")[-1].strip().lower()
        if last in US_STATE_ABBR or last in US_STATE_NAMES:
            return True
    return False


def _location_in_region_set(loc, country_set):
    """True if location's country is in the set, or (for North America) if loc is US state."""
    if not loc or not country_set:
        return False
    c = _extract_country_normalized(loc)
    if c in country_set:
        return True
    # North America set has "us"/"usa"/"united states" but not US states; treat US states as in region
    if {"us", "usa", "united states"} & country_set and _location_means_us(loc):
        return True
    return False


def _locations_overlap(a, b):
    """True if two location strings match (exact, one contains the other, both US, or region alias vs country)."""
    if not a or not b:
        return False
    a, b = str(a).strip(), str(b).strip()
    a_lower = a.lower()
    b_lower = b.lower()
    if a == b or (a in b) or (b in a):
        return True
    # US equivalence: US, USA, America, United States, United States of America = same
    if _location_means_us(a) and _location_means_us(b):
        return True
    # Region alias: thesis "Europe" / "EU" / "North America" etc. matches company in that region
    if a_lower in REGION_ALIASES and _location_in_region_set(b, REGION_ALIASES[a_lower]):
        return True
    if b_lower in REGION_ALIASES and _location_in_region_set(a, REGION_ALIASES[b_lower]):
        return True
    return False


def _location_lists_match(thesis_locations, company_locations):
    """True if any thesis location overlaps any company location. Compares to all locations."""
    if not thesis_locations or not company_locations:
        return False
    for t in thesis_locations:
        if not t:
            continue
        for c in company_locations:
            if _locations_overlap(t, c):
                return True
    return False


def companies_to_dataframe(companies):
    """Convert companies list to dataframe with standardized column names."""
    rows = []
    ebitda_source_counts = {
        "ebitda": 0,
        "EBITDA ($M)": 0,
        "estimated_ebitda": 0,
        "missing": 0,
    }
    ebitda_missing_names = []
    ebitda_examples = []
    for i, c in enumerate(companies):
        name = c.get("name") or c.get("company") or c.get("company_name") or f"Company {i+1}"
        desc = c.get("description") or c.get("summary") or c.get("products") or ""
        industry = c.get("industry") or c.get("industry_sector") or c.get("sector") or ""
        biz = c.get("business_model") or c.get("businessModel") or c.get("business") or ""
        revchar = c.get("revenue_characteristics") or c.get("Revenue Characteristics") or ""
        ownership = c.get("ownership") or c.get("Ownership type") or ""
        raw_country = c.get("country") or c.get("location") or c.get("HQ Country") or ""
        # Support multiple locations: list -> "Loc1; Loc2", string left as-is
        if isinstance(raw_country, list):
            country = "; ".join(str(x).strip() for x in raw_country if x)
        else:
            country = _safe_str(raw_country)
        # Backend sends ebitda (coalesced from target.ebitda or scrapedData.estimated_ebitda); accept all variants
        raw = c.get("ebitda") or c.get("EBITDA ($M)") or c.get("estimated_ebitda")
        ebitda = _safe_str(raw) if raw is not None else ""
        ebitda_source = "missing"
        for key in ("ebitda", "EBITDA ($M)", "estimated_ebitda"):
            if _has_content(c.get(key)):
                ebitda_source = key
                break
        ebitda_source_counts[ebitda_source] += 1
        if ebitda_source == "missing":
            ebitda_missing_names.append(name)
        elif len(ebitda_examples) < 10:
            ebitda_examples.append({"name": name, "source": ebitda_source, "value": ebitda})
        revenue = _safe_str(c.get("revenue") or c.get("Revenue ($M)") or "")
        
        # Build profile for description fallback
        profile = " ".join(filter(None, [industry, biz, desc, revchar, name]))
        
        rows.append({
            "Company Name": name,
            "Industry / Sector": industry,
            "Business Model": biz,
            "EBITDA ($M)": ebitda,
            "Revenue ($M)": revenue,
            "Ownership type": ownership,
            "HQ Country": country,
            "Revenue Characteristics": revchar,
            "Description": desc if desc else profile,
        })
    print("[scoring][ebitda] Source breakdown from inbound company payload:", file=sys.stderr)
    for source in ("ebitda", "EBITDA ($M)", "estimated_ebitda", "missing"):
        print(f"  - {source}: {ebitda_source_counts[source]}", file=sys.stderr)
    if ebitda_examples:
        print("[scoring][ebitda] Example values (first 10 non-missing):", file=sys.stderr)
        for ex in ebitda_examples:
            print(f"  - {ex['name']}: source={ex['source']} value={repr(ex['value'])}", file=sys.stderr)
    if ebitda_missing_names:
        preview = ebitda_missing_names[:10]
        suffix = " ..." if len(ebitda_missing_names) > 10 else ""
        print(
            f"[scoring][ebitda] Companies missing EBITDA-like fields ({len(ebitda_missing_names)}): "
            f"{preview}{suffix}",
            file=sys.stderr,
        )
    return pd.DataFrame(rows)


def _normalize_col_for_match(col):
    """Normalize column name for matching (strip BOM, collapse spaces, lower)."""
    if col is None or (isinstance(col, float) and np.isnan(col)):
        return ""
    s = str(col).strip().lower().replace("\ufeff", "").replace("  ", " ")
    return s


def compute_dynamic_weights(thesis_row, thesis_columns):
    """
    Compute weights based on which thesis fields have content.
    Only fields specified in the thesis get weight.
    """
    # Map thesis columns to feature groups (multiple keys can map to same group)
    col_to_group = {
        "industry / sector": "industry_text",
        "hq country": "country",
        "description": "desc_text",
        "business model": "model_text",
        "ownership type": "ownership",
        "ebitda ($m)": "num",
        "ebitda": "num",
        "revenue ($m)": "num",
        "revenue": "num",
        "revenue characteristics": "revchar_text",
    }

    # Determine which groups have thesis content
    groups_with_content = set()
    activation_trace = []
    for col in thesis_columns:
        col_norm = _normalize_col_for_match(col)
        if not col_norm:
            continue
        group = col_to_group.get(col_norm)
        if group is None:
            group = col_to_group.get(col_norm.strip())
        # Also match columns that contain "ebitda", "ebida" (typo), or "revenue"
        if group is None and ("ebitda" in col_norm or "ebida" in col_norm):
            group = "num"
        if group is None and "revenue" in col_norm:
            group = "num"
        # Add num if column has content, or if it's an EBITDA column (so we compare to company estimated_ebitda even when thesis cell is empty)
        if group is not None:
            val = thesis_row.get(col, "") if hasattr(thesis_row, "get") else getattr(thesis_row, col, "")
            has_val = _has_content(val)
            forced_num_by_ebitda_col = (group == "num" and ("ebitda" in col_norm or "ebida" in col_norm))
            activation_trace.append({
                "column": str(col),
                "normalized": col_norm,
                "mapped_group": group,
                "value": _safe_str(val),
                "has_content": has_val,
                "forced_num_by_ebitda_column": forced_num_by_ebitda_col and not has_val,
            })
            if has_val:
                groups_with_content.add(group)
            elif forced_num_by_ebitda_col:
                groups_with_content.add(group)
    
    # If no content at all, use description as fallback
    if not groups_with_content:
        groups_with_content.add("desc_text")
        activation_trace.append({
            "column": "<fallback>",
            "normalized": "",
            "mapped_group": "desc_text",
            "value": "",
            "has_content": False,
            "forced_num_by_ebitda_column": False,
            "note": "No thesis fields had content; using desc_text fallback",
        })
    
    # Assign weights only to groups with content
    weights = {}
    total_base = 0
    custom_base_weights = globals().get("_CUSTOM_BASE_WEIGHTS", {}) or {}
    for group_name in groups_with_content:
        if group_name in FEATURE_GROUPS:
            custom_val = custom_base_weights.get(group_name)
            if isinstance(custom_val, (int, float)) and np.isfinite(custom_val) and custom_val > 0:
                weights[group_name] = float(custom_val)
            else:
                weights[group_name] = FEATURE_GROUPS[group_name]["base_weight"]
            total_base += weights[group_name]
    
    # Normalize so weights sum to 1
    if total_base > 0:
        weights = {k: v / total_base for k, v in weights.items()}
    
    return weights, groups_with_content, activation_trace


def build_feature_matrix(combined, cols, gtype, numeric_pipe):
    """Build feature matrix for a group. Returns None if can't build."""
    available = [c for c in cols if c in combined.columns]
    if not available:
        return None
    
    if gtype == "numeric":
        X = combined[available]
        if X.empty or X.isna().all().all():
            return None
        try:
            mat = numeric_pipe.fit_transform(X)
            if mat.shape[1] == 0:
                return None
            return mat
        except ValueError:
            return None
            
    elif gtype == "categorical":
        X = combined[available[0]]
        non_empty = X.apply(lambda x: len(x) > 0 if isinstance(x, list) else bool(x))
        if not non_empty.any():
            return None
        try:
            trans = MLBBinarizer()
            mat = trans.fit_transform(X)
            if mat.shape[1] == 0:
                return None
            return mat
        except:
            return None
            
    else:  # text
        X = combined[available].fillna("").astype(str)
        if isinstance(X, pd.DataFrame) and X.shape[1] > 1:
            X = X.agg(" ".join, axis=1)
        elif isinstance(X, pd.DataFrame):
            X = X.iloc[:, 0]
        if X.str.strip().eq("").all():
            return None
        try:
            trans = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), min_df=1, max_features=2000)
            return trans.fit_transform(X)
        except ValueError:
            return None


def _vector_has_signal(vec):
    """Return True when a thesis vector is non-empty/non-zero."""
    if vec is None:
        return False
    if sp.issparse(vec):
        return vec.nnz > 0
    arr = np.asarray(vec)
    if arr.size == 0:
        return False
    return np.any(np.abs(arr) > 1e-12)


def _extract_number_from_string(s):
    """
    Extract a single numeric value from a string, handling $M/$B/$K and commas.
    Returns float or np.nan. Used so '50M', '1.5B', '1,500' all parse correctly.
    """
    try:
        if pd.isna(s) or s is None:
            return np.nan
    except (TypeError, ValueError):
        pass
    if isinstance(s, (int, float)) and np.isfinite(s):
        return float(s)
    if isinstance(s, (np.integer, np.floating)) and np.isfinite(s):
        return float(s)
    s = str(s).strip().replace(",", "").strip()
    if not s:
        return np.nan
    s_upper = s.upper().replace("$", "").strip()
    # Suffixes for $M (millions): K=0.001, M=1, B=1000
    mult = 1.0
    for suffix, m in [("B", 1000.0), ("BN", 1000.0), ("BILLION", 1000.0), ("M", 1.0), ("MN", 1.0), ("MILLION", 1.0), ("K", 0.001), ("THOUSAND", 0.001)]:
        if s_upper.endswith(suffix) and len(s_upper) > len(suffix):
            try:
                num = float(s_upper[:-len(suffix)].strip())
                return num * m
            except ValueError:
                break
    # Plain number
    try:
        return float(s)
    except ValueError:
        pass
    # First number in string (e.g. "Revenue 50M" -> 50, then we'd need M again - keep simple)
    m = re.search(r"[-+]?\d+(?:\.\d+)?", s)
    if m:
        try:
            return float(m.group(0))
        except ValueError:
            pass
    return np.nan


def _parse_range_to_bounds(s):
    """Parse a range string like '5-25', '5 – 25', or '15' to (lo, hi). Returns (nan, nan) if empty/invalid."""
    s = _safe_str(s)
    if not s:
        return (np.nan, np.nan)
    s = s.replace(",", "")
    # Normalize dash-like characters (en-dash U+2013, em-dash) to hyphen for range splitting
    for dash in ("\u2013", "\u2014", "\u2212"):
        s = s.replace(dash, "-")
    if "-" in s and not s.strip().startswith("-"):
        parts = s.split("-", 1)
        lo = _extract_number_from_string(parts[0].strip())
        hi = _extract_number_from_string(parts[1].strip())
        if np.isfinite(lo) and np.isfinite(hi):
            return (lo, hi)
    val = _extract_number_from_string(s)
    if np.isfinite(val):
        return (val, val)
    return (np.nan, np.nan)


def _parse_single_numeric(s):
    """Parse a cell to a single number: midpoint for range, value for single. Returns np.nan if empty/invalid."""
    lo, hi = _parse_range_to_bounds(s)
    if np.isnan(lo) and np.isnan(hi):
        return np.nan
    if np.isnan(lo):
        return hi
    if np.isnan(hi):
        return lo
    return (lo + hi) / 2.0


def _resolve_ebitda_column(combined):
    """Return the actual EBITDA column name in combined, or None. Prefer canonical 'EBITDA ($M)'."""
    if combined is None or combined.shape[0] == 0:
        return None
    if "EBITDA ($M)" in combined.columns:
        return "EBITDA ($M)"
    for c in combined.columns:
        if c and "ebitda" in str(c).lower():
            return c
    return None


def _get_ebitda_out_of_range_mask(combined, ebitda_col):
    """
    Return a boolean array of length (n_companies): True where company has EBITDA outside thesis range.
    Returns None if thesis has no valid EBITDA range.
    Only companies with *parseable* EBITDA that is outside [t_lo, t_hi] get the heavy penalty.
    Missing/empty EBITDA is NOT marked out-of-range (so they don't get 0%); unparseable content is.
    """
    if not ebitda_col or ebitda_col not in combined.columns or combined.shape[0] < 2:
        return None
    thesis_val = combined[ebitda_col].iloc[0]
    t_lo, t_hi = _parse_range_to_bounds(thesis_val)
    if np.isnan(t_lo) or np.isnan(t_hi):
        return None
    n = len(combined) - 1
    out_of_range = np.zeros(n, dtype=bool)
    for i in range(1, len(combined)):
        raw = combined[ebitda_col].iloc[i]
        company_val = _parse_single_numeric(raw)
        if np.isfinite(company_val):
            if company_val < t_lo or company_val > t_hi:
                out_of_range[i - 1] = True
        elif _has_content(raw):
            # Has content but failed to parse → treat as out of range
            out_of_range[i - 1] = True
        # else: missing/empty → leave False so company is not pushed to 0%
    return out_of_range


def _numeric_similarity_with_ebitda_range_penalty(combined, ebitda_col, fallback_similarities):
    """
    When thesis has an EBITDA range, penalize companies with EBITDA outside range or unparseable.
    Missing/empty EBITDA keeps fallback (no extra penalty) so we don't create too many 0% scores.
    """
    OUT_OF_RANGE_PENALTY = 0.2
    if not ebitda_col or ebitda_col not in combined.columns or combined.shape[0] < 2:
        return fallback_similarities
    thesis_val = combined[ebitda_col].iloc[0]
    t_lo, t_hi = _parse_range_to_bounds(thesis_val)
    if np.isnan(t_lo) or np.isnan(t_hi):
        return fallback_similarities
    result = np.array(fallback_similarities, dtype=float, copy=True)
    for i in range(1, len(combined)):
        company_val = _parse_single_numeric(combined[ebitda_col].iloc[i])
        if np.isfinite(company_val):
            if company_val < t_lo or company_val > t_hi:
                result[i - 1] = OUT_OF_RANGE_PENALTY
        elif _has_content(combined[ebitda_col].iloc[i]):
            result[i - 1] = OUT_OF_RANGE_PENALTY  # unparseable content
        # else: missing → keep fallback
    return result


def _numeric_similarity_from_distance(mat):
    """
    Stable numeric similarity using distance-to-thesis instead of cosine.
    This avoids 1D cosine collapsing to +/-1 after scaling.
    """
    arr = np.asarray(mat)
    if arr.ndim != 2 or arr.shape[0] < 2:
        return np.array([])
    thesis = arr[0]
    companies = arr[1:]
    dists = np.linalg.norm(companies - thesis, axis=1)
    if dists.size == 0:
        return np.array([])
    scale = np.percentile(dists, 75)
    if not np.isfinite(scale) or scale <= 1e-9:
        scale = dists.max() if np.isfinite(dists.max()) and dists.max() > 1e-9 else 1.0
    sims = 1.0 / (1.0 + (dists / scale))
    return np.clip(sims, 0.0, 1.0)


def main():
    # Load input
    inp = json.load(sys.stdin)
    thesis_csv = inp.get("thesis_csv", "")
    companies = inp.get("companies", [])
    custom_weights_raw = inp.get("custom_weights", {})
    custom_weights = {}
    if isinstance(custom_weights_raw, dict):
        for k, v in custom_weights_raw.items():
            if k not in FEATURE_GROUPS:
                continue
            try:
                num = float(v)
            except (TypeError, ValueError):
                continue
            if np.isfinite(num) and num > 0:
                custom_weights[k] = num
    global _CUSTOM_BASE_WEIGHTS
    _CUSTOM_BASE_WEIGHTS = custom_weights

    print(f"\n{'='*60}", file=sys.stderr)
    print("RAW THESIS CSV:", file=sys.stderr)
    print(thesis_csv, file=sys.stderr)
    if custom_weights:
        print(f"[scoring] Custom base weights from API: {custom_weights}", file=sys.stderr)
    else:
        print("[scoring] No custom base weights provided; using defaults", file=sys.stderr)
    print(f"{'='*60}\n", file=sys.stderr)

    if not thesis_csv or not companies:
        print(json.dumps({"scores": {}, "error": "thesis_csv and companies required"}))
        sys.exit(1)

    # Parse thesis CSV
    try:
        from io import StringIO
        thesis_df = pd.read_csv(StringIO(thesis_csv))
    except Exception as e:
        print(json.dumps({"scores": {}, "error": f"Invalid thesis CSV: {e}"}))
        sys.exit(1)

    # Drop non-criteria columns first so thesis row and columns stay in sync
    for drop_col in ["Hold Period (Years)", "ID"]:
        if drop_col in thesis_df.columns:
            thesis_df = thesis_df.drop(columns=[drop_col])

    # Get thesis row after drop so index matches thesis_df.columns
    thesis_row = thesis_df.iloc[0].copy() if len(thesis_df) > 0 else pd.Series()

    # Convert companies to dataframe (ebitda can come from company.ebitda or company.estimated_ebitda)
    companies_df = companies_to_dataframe(companies)
    company_names = companies_df["Company Name"].tolist()
    companies_df = companies_df.drop(columns=["Company Name"])
    n_with_ebitda = companies_df["EBITDA ($M)"].apply(lambda v: _has_content(v)).sum()
    print(f"[scoring] Companies with EBITDA/estimated_ebitda in payload: {n_with_ebitda} of {len(companies_df)}", file=sys.stderr)

    # Normalize thesis column names so EBITDA/Revenue land in canonical columns used by num group
    rename_ebitda = None
    rename_revenue = None
    for col in list(thesis_df.columns):
        n = _normalize_col_for_match(col)
        if ("ebitda" in n or n == "ebitda") and col != "EBITDA ($M)":
            rename_ebitda = col
            break
    for col in list(thesis_df.columns):
        n = _normalize_col_for_match(col)
        if ("revenue" in n or n == "revenue") and col != "Revenue ($M)":
            rename_revenue = col
            break
    if rename_ebitda:
        if "EBITDA ($M)" in thesis_df.columns:
            thesis_df = thesis_df.drop(columns=[rename_ebitda])
            if rename_ebitda in thesis_row.index:
                thesis_row = thesis_row.drop(rename_ebitda)
        else:
            thesis_df = thesis_df.rename(columns={rename_ebitda: "EBITDA ($M)"})
            if rename_ebitda in thesis_row.index:
                thesis_row = thesis_row.rename(index={rename_ebitda: "EBITDA ($M)"})
    if rename_revenue:
        if "Revenue ($M)" in thesis_df.columns:
            thesis_df = thesis_df.drop(columns=[rename_revenue])
            if rename_revenue in thesis_row.index:
                thesis_row = thesis_row.drop(rename_revenue)
        else:
            thesis_df = thesis_df.rename(columns={rename_revenue: "Revenue ($M)"})
            if rename_revenue in thesis_row.index:
                thesis_row = thesis_row.rename(index={rename_revenue: "Revenue ($M)"})
    # Ensure no duplicate columns (e.g. CSV had both "EBITDA" and "EBITDA ($M)")
    if thesis_df.columns.duplicated().any():
        thesis_df = thesis_df.loc[:, ~thesis_df.columns.duplicated(keep="first")]
    if thesis_row.index.duplicated().any():
        thesis_row = thesis_row[~thesis_row.index.duplicated(keep="first")]

    # Compute DYNAMIC WEIGHTS based on thesis content
    weights, active_groups, activation_trace = compute_dynamic_weights(thesis_row, thesis_df.columns)

    # Ensure num (EBITDA/Revenue) is active when: thesis has EBITDA column, or any company has EBITDA/estimated_ebitda
    def _recompute_weights():
        total_base = 0
        for g in active_groups:
            if g not in FEATURE_GROUPS:
                continue
            custom_val = custom_weights.get(g)
            if isinstance(custom_val, (int, float)) and np.isfinite(custom_val) and custom_val > 0:
                total_base += float(custom_val)
            else:
                total_base += FEATURE_GROUPS[g]["base_weight"]
        if total_base > 0:
            out = {}
            for g in active_groups:
                if g not in FEATURE_GROUPS:
                    continue
                custom_val = custom_weights.get(g)
                base = float(custom_val) if isinstance(custom_val, (int, float)) and np.isfinite(custom_val) and custom_val > 0 else FEATURE_GROUPS[g]["base_weight"]
                out[g] = base / total_base
            return out
        return weights

    if "num" not in active_groups:
        # Safety 1: thesis has canonical EBITDA column
        if "EBITDA ($M)" in thesis_df.columns:
            active_groups.add("num")
            weights = _recompute_weights()
        # Safety 2: any company has EBITDA or estimated_ebitda
        elif "EBITDA ($M)" in companies_df.columns and companies_df["EBITDA ($M)"].apply(lambda v: _has_content(v)).any():
            active_groups.add("num")
            weights = _recompute_weights()
        # Safety 3: any thesis column name looks like EBITDA (normalized)
        else:
            for c in thesis_df.columns:
                n = _normalize_col_for_match(c)
                if "ebitda" in n or "ebida" in n:
                    active_groups.add("num")
                    weights = _recompute_weights()
                    break

    print(f"\n{'='*60}", file=sys.stderr)
    print("THESIS->WEIGHT ACTIVATION TRACE", file=sys.stderr)
    print(f"{'='*60}", file=sys.stderr)
    for t in activation_trace:
        note = t.get("note")
        if note:
            print(f"- {note}", file=sys.stderr)
            continue
        forced = " (forced num from EBITDA column)" if t.get("forced_num_by_ebitda_column") else ""
        print(
            f"- col={repr(t['column'])} -> group={t['mapped_group']} "
            f"has_content={t['has_content']} value={repr(t['value'])}{forced}",
            file=sys.stderr,
        )
    print(f"{'='*60}\n", file=sys.stderr)

    print(f"\n{'='*60}", file=sys.stderr)
    print("DYNAMIC WEIGHTS (based on thesis content):", file=sys.stderr)
    print(f"Thesis columns: {list(thesis_df.columns)}", file=sys.stderr)
    if "EBITDA ($M)" in thesis_df.columns:
        thesis_ebitda_val = thesis_df["EBITDA ($M)"].iloc[0] if len(thesis_df) > 0 else ""
        print(f"Thesis EBITDA ($M) value: {repr(thesis_ebitda_val)}", file=sys.stderr)
    companies_with_ebitda = (companies_df["EBITDA ($M)"].apply(lambda v: _has_content(v)).sum() if "EBITDA ($M)" in companies_df.columns else 0)
    print(f"Companies with EBITDA/estimated_ebitda: {companies_with_ebitda} of {len(companies_df)}", file=sys.stderr)
    for group, weight in sorted(weights.items(), key=lambda x: -x[1]):
        print(f"  {group}: {weight:.2f} ({weight*100:.0f}%)", file=sys.stderr)
    print(f"Active groups: {active_groups}", file=sys.stderr)
    print(f"{'='*60}\n", file=sys.stderr)

    # Align columns between thesis and companies (use unique column names only)
    all_cols = sorted(set(companies_df.columns) | set(thesis_df.columns))
    for c in all_cols:
        if c not in thesis_df.columns:
            thesis_df[c] = ""
        if c not in companies_df.columns:
            companies_df[c] = ""
    # Reindex with unique list so concat never sees duplicate columns
    thesis_df = thesis_df.reindex(columns=all_cols, fill_value="")
    companies_df = companies_df.reindex(columns=all_cols, fill_value="")

    # Combine thesis (row 0) and companies
    combined = pd.concat([thesis_df, companies_df], ignore_index=True)

    # Expand industry text
    if "Industry / Sector" in combined.columns:
        combined["Industry / Sector Expanded"] = combined["Industry / Sector"].apply(expand_industry_text)

    # Convert categorical columns to lists
    if "Ownership type" in combined.columns:
        combined["Ownership type"] = combined["Ownership type"].fillna("").astype(str).apply(
            lambda x: [s.strip() for s in x.split(";") if s.strip()] if x.strip() else []
        )
    if "HQ Country" in combined.columns:
        combined["HQ Country"] = combined["HQ Country"].fillna("").astype(str).apply(
            lambda x: [s.strip() for s in x.split(";") if s.strip()] if x.strip() else []
        )

    # Build numeric pipeline
    numeric_pipe = Pipeline([
        ("range_to_bounds", RangeToBounds()),
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", StandardScaler()),
    ])

    # Build feature matrices ONLY for groups with weight
    feature_matrices = {}
    for group_name, weight in weights.items():
        if weight <= 0:
            continue
        group_info = FEATURE_GROUPS.get(group_name)
        if not group_info:
            continue

        if group_name == "country" and "HQ Country" in combined.columns:
            # Custom location matching: compare thesis to all company locations (no normalization).
            # Similarity = 1 if any thesis location overlaps any company location, else 0.
            thesis_locs = combined.iloc[0]["HQ Country"]
            if not isinstance(thesis_locs, list):
                thesis_locs = [thesis_locs] if thesis_locs else []
            n_companies = len(company_names)
            # Matrix: row 0 = thesis (dummy 1), row 1+i = 1 if company i matches else 0
            custom = np.ones((1 + n_companies, 1))
            for i in range(n_companies):
                company_locs = combined.iloc[1 + i]["HQ Country"]
                if not isinstance(company_locs, list):
                    company_locs = [company_locs] if company_locs else []
                custom[1 + i, 0] = 1.0 if _location_lists_match(thesis_locs, company_locs) else 0.0
            feature_matrices[group_name] = custom
            continue

        # Use expanded industry if available
        cols = group_info["columns"]
        if group_name == "industry_text" and "Industry / Sector Expanded" in combined.columns:
            cols = ["Industry / Sector Expanded"]
        
        mat = build_feature_matrix(combined, cols, group_info["type"], numeric_pipe)
        if mat is not None:
            feature_matrices[group_name] = mat
            print(
                f"[scoring][feature_matrix] Built group={group_name} type={group_info['type']} "
                f"cols={cols} shape={mat.shape}",
                file=sys.stderr,
            )
        else:
            print(
                f"[scoring][feature_matrix] Skipped group={group_name} type={group_info['type']} "
                f"cols={cols} (no usable matrix from available data)",
                file=sys.stderr,
            )

    if not feature_matrices:
        # Last resort: give everyone 50
        scores = {name: 50.0 for name in company_names}
        print(json.dumps({"scores": scores}))
        sys.exit(0)

    # Compute similarities and scores
    n_companies = len(company_names)
    group_scores = {}  # For logging
    weighted_similarities = np.zeros(n_companies)
    total_used_weight = 0.0
    used_weights = {}

    # Mask for companies with EBITDA outside thesis range (used for strong global penalty)
    ebitda_col = _resolve_ebitda_column(combined)
    ebitda_out_of_range_mask = _get_ebitda_out_of_range_mask(combined, ebitda_col) if ebitda_col else None
    if ebitda_out_of_range_mask is not None and ebitda_col:
        t_lo, t_hi = _parse_range_to_bounds(combined[ebitda_col].iloc[0])
        if np.isfinite(t_lo) and np.isfinite(t_hi):
            print(f"[scoring] Thesis EBITDA range: [{t_lo}, {t_hi}] ($M) (column={repr(ebitda_col)})", file=sys.stderr)
        # Log every company's parsed EBITDA and in/out of range so we can verify
        for j, name in enumerate(company_names):
            raw_cell = combined[ebitda_col].iloc[1 + j]
            company_val = _parse_single_numeric(raw_cell)
            in_r = "IN" if not ebitda_out_of_range_mask[j] else "OUT"
            if np.isfinite(company_val):
                print(f"[scoring] EBITDA check: {name} parsed={company_val} ({in_r} range) raw={repr(raw_cell)}", file=sys.stderr)
            elif _has_content(raw_cell):
                print(f"[scoring] EBITDA check: {name} FAILED_TO_PARSE ({in_r}) raw={repr(raw_cell)}", file=sys.stderr)
            else:
                print(f"[scoring] EBITDA check: {name} MISSING ({in_r})", file=sys.stderr)
        if np.any(ebitda_out_of_range_mask):
            print(f"[scoring] EBITDA out-of-range (will apply penalty): {[n for n, out in zip(company_names, ebitda_out_of_range_mask) if out]}", file=sys.stderr)

    print(f"\n{'='*60}", file=sys.stderr)
    print("SIMILARITY SCORES BY CATEGORY", file=sys.stderr)
    print(f"{'='*60}\n", file=sys.stderr)

    for group_name, mat in feature_matrices.items():
        weight = weights.get(group_name, 0)
        if weight <= 0:
            continue

        # Thesis is row 0, companies are rows 1+
        thesis_vec = mat[0:1]
        company_vecs = mat[1:]

        # Check thesis signal directly; do not infer emptiness from no matches.
        if not _vector_has_signal(thesis_vec):
            print(f"[{group_name}] SKIPPED - thesis vector is empty", file=sys.stderr)
            continue

        # Compute similarity: each company vs thesis
        if group_name == "num":
            base_similarities = _numeric_similarity_from_distance(mat)
            ebitda_col = "EBITDA ($M)"
            similarities = _numeric_similarity_with_ebitda_range_penalty(
                combined, ebitda_col, base_similarities
            )
        else:
            similarities = cosine_similarity(company_vecs, thesis_vec).ravel()

        if similarities.size == 0:
            print(f"[{group_name}] SKIPPED - could not compute similarities", file=sys.stderr)
            continue
        
        # Store for logging
        group_scores[group_name] = {
            name: round(float(s), 4) for name, s in zip(company_names, similarities)
        }
        
        # Add weighted contribution
        weighted_similarities += weight * similarities
        total_used_weight += weight
        used_weights[group_name] = weight
        
        # Log this group
        print(f"[{group_name}] (weight: {weight:.2f})", file=sys.stderr)
        for name, sim in zip(company_names, similarities):
            contrib = weight * sim
            print(f"  {name}: {sim:.4f} (contrib: {contrib:.4f})", file=sys.stderr)
        print("", file=sys.stderr)

    # Normalize by total weight used
    if total_used_weight > 0:
        weighted_similarities /= total_used_weight
    print(f"[scoring] Used weights after skip/availability: {used_weights}", file=sys.stderr)

    # Strong global penalty when EBITDA is outside thesis range (so score drops regardless of other factors)
    if ebitda_out_of_range_mask is not None and np.any(ebitda_out_of_range_mask):
        OUT_OF_RANGE_GLOBAL_FACTOR = 0.3  # Multiply combined score by 0.3 so out-of-range companies get low scores
        weighted_similarities[ebitda_out_of_range_mask] *= OUT_OF_RANGE_GLOBAL_FACTOR
        print(f"[scoring] Applied EBITDA out-of-range penalty (factor={OUT_OF_RANGE_GLOBAL_FACTOR})", file=sys.stderr)
    
    # Log combined scores
    print(f"{'='*60}", file=sys.stderr)
    print("COMBINED RAW SCORES (weighted average of similarities)", file=sys.stderr)
    print(f"Total weight used: {total_used_weight:.2f}", file=sys.stderr)
    print(f"{'='*60}\n", file=sys.stderr)
    
    for name, score in zip(company_names, weighted_similarities):
        print(f"  {name}: {score:.4f}", file=sys.stderr)
    
    if len(weighted_similarities) > 0:
        print(f"\n  Range: {weighted_similarities.min():.4f} - {weighted_similarities.max():.4f}", file=sys.stderr)

    # Scale to 0-100: spread scores but avoid forcing the worst to 0% (they may still have e.g. correct location).
    # Map in-range raw scores to [15, 95] so the lowest in-range gets 15%, not 0%. 100% only for near-perfect.
    raw_clipped = np.clip(weighted_similarities, 0.0, 1.0)
    in_range = np.ones(n_companies, dtype=bool)
    if ebitda_out_of_range_mask is not None and np.any(ebitda_out_of_range_mask):
        in_range = ~ebitda_out_of_range_mask
    scores_for_scale = raw_clipped[in_range] if np.any(in_range) else raw_clipped
    scale_min = np.min(scores_for_scale)
    scale_max = np.max(scores_for_scale)
    denom = scale_max - scale_min
    SCORE_FLOOR = 15.0   # worst in-range company gets 15%, not 0%
    SCORE_CEILING = 95.0  # best gets 95% unless near-perfect
    if denom > 1e-9:
        normalized = (raw_clipped - scale_min) / denom
        normalized = np.clip(normalized, 0.0, 1.0)  # out-of-range can be < 0
        final_scores = SCORE_FLOOR + (SCORE_CEILING - SCORE_FLOOR) * normalized
    else:
        final_scores = SCORE_FLOOR + (SCORE_CEILING - SCORE_FLOOR) * raw_clipped
    # Grant 100 only for near-perfect raw similarity
    near_perfect = raw_clipped >= 0.98
    final_scores[near_perfect] = 100.0

    # EBITDA out-of-range or unparseable: cap so they cannot score above 50.
    # Apply mask-based cap, then do a final pass so no out-of-range company is missed (e.g. parsing/column edge cases).
    EBITDA_CAP = 50.0
    if ebitda_out_of_range_mask is not None and np.any(ebitda_out_of_range_mask):
        final_scores[ebitda_out_of_range_mask] = np.minimum(
            final_scores[ebitda_out_of_range_mask], EBITDA_CAP
        )
    # Safety pass: re-check every company against thesis range and cap at 50 if outside/unparseable
    if ebitda_col and ebitda_col in combined.columns and combined.shape[0] > 1:
        thesis_val = combined[ebitda_col].iloc[0]
        t_lo, t_hi = _parse_range_to_bounds(thesis_val)
        if np.isfinite(t_lo) and np.isfinite(t_hi):
            for j in range(n_companies):
                raw = combined[ebitda_col].iloc[1 + j]
                company_val = _parse_single_numeric(raw)
                if np.isfinite(company_val):
                    if company_val < t_lo or company_val > t_hi:
                        final_scores[j] = min(final_scores[j], EBITDA_CAP)
                elif _has_content(raw):
                    final_scores[j] = min(final_scores[j], EBITDA_CAP)
    final_scores = np.clip(final_scores, 0, 100)

    # Log final scores
    print(f"\n{'='*60}", file=sys.stderr)
    print("FINAL SCORES (0-100 scale)", file=sys.stderr)
    print(f"{'='*60}\n", file=sys.stderr)
    
    for name, raw, final in zip(company_names, weighted_similarities, final_scores):
        print(f"  {name}: {final:.1f}% (raw similarity: {raw:.4f})", file=sys.stderr)
    
    print(f"\n{'='*60}\n", file=sys.stderr)

    # Output JSON
    scores = {name: round(float(s), 1) for name, s in zip(company_names, final_scores)}
    print(json.dumps({"scores": scores}))


if __name__ == "__main__":
    main()
