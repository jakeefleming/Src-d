import os
import sys
import argparse
import csv
import json
import time
import re
from typing import Dict, List, Optional, Tuple, Set
from urllib.parse import urljoin, urlparse, urldefrag

import requests
from bs4 import BeautifulSoup

# Paths relative to this script (backend/scripts/ when hosted with backend)
_SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
_BACKEND_ROOT = os.path.abspath(os.path.join(_SCRIPT_DIR, ".."))

# Load .env so OPENAI_API_KEY is available without shell exports
try:
    from dotenv import load_dotenv  # type: ignore
    _ENV_PATH = os.path.join(_BACKEND_ROOT, ".env")
    if os.path.exists(_ENV_PATH):
        load_dotenv(_ENV_PATH, override=False)
    else:
        load_dotenv()
except Exception:
    # dotenv is optional; script functions without LLM if not installed
    pass


USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/127.0.0.0 Safari/537.36"
)


def log_print(*args, **kwargs):
    """Print and immediately flush stdout to ensure output appears."""
    print(*args, **kwargs, flush=True)


def read_companies_from_csv(csv_path: str) -> List[Tuple[str, Optional[str]]]:
    """
    Read companies from CSV. Supports two formats:
    1. Company Name, URL (two columns)
    2. Company Name (single column - URL will be looked up)
    """
    companies: List[Tuple[str, Optional[str]]] = []
    with open(csv_path, newline="", encoding="utf-8") as f:
        reader = csv.reader(f)
        first_row = True
        for row in reader:
            if not row or len(row) < 1:
                continue
            
            name = row[0].strip()
            if not name:
                continue
            
            # Check if single column (name only) or two columns (name, url)
            has_url = len(row) >= 2 and row[1].strip()
            url = row[1].strip() if has_url else None
            
            # Skip header row - check if first row looks like headers
            if first_row:
                first_row = False
                name_lower = name.lower()
                
                # Common header patterns
                header_patterns = [
                    "company", "name", "company name", "organization", "org"
                ]
                
                # Check if this looks like a header row
                is_header = (
                    any(pattern in name_lower for pattern in header_patterns) or
                    (has_url and url and any(pattern in url.lower() for pattern in ["url", "website", "link", "web", "domain", "site"]))
                )
                
                if is_header:
                    continue
            
            # If URL provided, validate it
            if has_url and url:
                # Validate URL format
                if url.startswith(("http://", "https://", "www.")) or "." in url:
                    companies.append((name, url))
            else:
                # Name only - URL will be looked up later
                companies.append((name, None))
    return companies


def http_get(url: str, timeout: int = 15, max_retries: int = 2) -> Optional[str]:
    headers = {"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml"}
    for attempt in range(max_retries + 1):
        try:
            resp = requests.get(url, headers=headers, timeout=timeout, allow_redirects=True)
            if resp.status_code == 200 and "text/html" in resp.headers.get("Content-Type", ""):
                return resp.text
        except requests.RequestException:
            pass
        time.sleep(1.0 * (attempt + 1))
    return None


def http_get_js(url: str, timeout: int = 15) -> Optional[str]:
    """Render JS with Playwright if available. Returns HTML or None."""
    try:
        from playwright.sync_api import sync_playwright  # type: ignore
    except Exception:
        print("Playwright not installed; falling back to non-JS fetching for", url)
        return None

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(user_agent=USER_AGENT)
            page = context.new_page()
            page.set_default_timeout(timeout * 1000)
            page.goto(url, wait_until="networkidle")
            html = page.content()
            browser.close()
            return html
    except Exception:
        return None


def normalize_url(base_url: str, href: str) -> Optional[str]:
    if not href:
        return None
    href = href.strip()
    # remove fragments
    href, _ = urldefrag(href)
    absolute = urljoin(base_url, href)
    # remove trailing slashes for normalization
    if absolute.endswith('/'):
        absolute = absolute[:-1]
    return absolute


def is_internal_url(seed_url: str, candidate: str) -> bool:
    try:
        s = urlparse(seed_url)
        c = urlparse(candidate)
        return (c.scheme in ("http", "https")) and (c.netloc == s.netloc)
    except Exception:
        return False


RELEVANT_HINTS = [
    "product",
    "products",
    "solution",
    "solutions",
    "service",
    "services",
    "capabilit",
    "offerings",
    "about",
    "company",
    "leadership",
    "management",
    "team",
    "board",
    "investor",
    "who we are",
]


def score_link(url: str) -> int:
    path = urlparse(url).path.lower()
    score = 0
    for hint in RELEVANT_HINTS:
        if hint in path:
            score += 5
    # deprioritize obvious non-content
    if any(x in path for x in ["/privacy", "/terms", "/legal", "/login", "/signup", "/careers", "/jobs", "/blog/"]):
        score -= 3
    return score


def extract_links(base_url: str, html: str) -> List[str]:
    soup = BeautifulSoup(html, "html.parser")
    links: List[str] = []
    for a in soup.find_all('a', href=True):
        normalized = normalize_url(base_url, a.get('href'))
        if normalized:
            links.append(normalized)
    return links


def crawl_site(seed_url: str, max_pages: int = 6, max_depth: int = 2, request_delay: float = 0.5, render_js: bool = False) -> Tuple[List[str], Dict[str, str]]:
    visited: Set[str] = set()
    # Use FIFO queue (BFS) to cover the whole site more uniformly
    from collections import deque
    queue = deque([seed_url])

    pages_html: Dict[str, str] = {}
    depth_map: Dict[str, int] = {seed_url: 0}

    while queue and len(visited) < max_pages:
        url = queue.popleft()
        if url in visited:
            continue
        visited.add(url)

        html = None
        if render_js:
            html = http_get_js(url)
        if not html:
            html = http_get(url)
        if not html:
            continue
        pages_html[url] = html

        current_depth = depth_map.get(url, 0)
        if current_depth >= max_depth:
            continue

        # enqueue internal links
        for link in extract_links(url, html):
            if link in visited:
                continue
            if not is_internal_url(seed_url, link):
                continue
            if link not in depth_map:
                depth_map[link] = current_depth + 1
                queue.append(link)

        time.sleep(request_delay)

    ordered_urls = sorted(pages_html.keys(), key=lambda u: score_link(u), reverse=True)
    return ordered_urls, pages_html


def extract_text_from_soup(soup: BeautifulSoup) -> str:
    for tag in soup(["script", "style", "noscript", "template"]):
        tag.decompose()
    text = soup.get_text("\n", strip=True)
    # Collapse excessive newlines
    text = re.sub(r"\n{2,}", "\n", text)
    return text


def find_section_by_keywords(text: str, keywords: List[str], window_chars: int = 2200) -> Optional[str]:
    lowered = text.lower()
    for kw in keywords:
        idx = lowered.find(kw.lower())
        if idx != -1:
            start = max(0, idx - window_chars // 3)
            end = min(len(text), idx + window_chars)
            return text[start:end]
    return None


def extract_with_heuristics(html: str) -> Dict[str, Optional[str]]:
    soup = BeautifulSoup(html, "html.parser")
    text = extract_text_from_soup(soup)

    # Products/services
    products_section = find_section_by_keywords(
        text,
        [
            "products",
            "our products",
            "solutions",
            "what we make",
            "services",
            "capabilities",
            "offerings",
        ],
    )

    # Parent company / subsidiary
    parent_section = find_section_by_keywords(
        text,
        [
            "subsidiary of",
            "a subsidiary of",
            "acquired by",
            "part of",
            "member of",
            "parent company",
            "a division of",
        ],
    )

    # Management / leadership
    management_section = find_section_by_keywords(
        text,
        [
            "management",
            "leadership",
            "executive team",
            "board of directors",
            "founder",
            "chief executive officer",
            "ceo",
            "cfo",
            "cto",
            "vp",
            "president",
        ],
    )

    return {
        "products_raw": products_section,
        "parent_company_raw": parent_section,
        "management_raw": management_section,
        "page_text_sample": text[:4000],
    }


def aggregate_extractions(pages_html: Dict[str, str]) -> Dict[str, Optional[str]]:
    combined: Dict[str, Optional[str]] = {
        "products_raw": None,
        "parent_company_raw": None,
        "management_raw": None,
        "page_text_sample": "",
    }
    # prefer pages with high relevance
    for url in sorted(pages_html.keys(), key=lambda u: score_link(u), reverse=True):
        page_result = extract_with_heuristics(pages_html[url])
        if not combined["products_raw"] and page_result.get("products_raw"):
            combined["products_raw"] = page_result["products_raw"]
        if not combined["parent_company_raw"] and page_result.get("parent_company_raw"):
            combined["parent_company_raw"] = page_result["parent_company_raw"]
        if not combined["management_raw"] and page_result.get("management_raw"):
            combined["management_raw"] = page_result["management_raw"]
        # accumulate some text for LLM
        if len(combined["page_text_sample"]) < 12000:
            combined["page_text_sample"] += (page_result.get("page_text_sample") or "") + "\n"
    return combined


def llm_summarize(
    context: str,
    company_name: str,
    *,
    model: str = "gpt-4o-mini",
    max_tokens: int = 1200,
    context_chars: int = 20000,
) -> Optional[Dict[str, Optional[str]]]:
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        log_print(f"  ⚠️  No OPENAI_API_KEY found in environment")
        return None

    try:
        import openai  # type: ignore
    except Exception as e:
        log_print(f"  ⚠️  OpenAI SDK not installed: {e}")
        return None

    client = openai.OpenAI(api_key=api_key)
    prompt = (
        f"You are extracting structured company info.\n"
        f"Company: {company_name}\n"
        "From the provided website text, summarize in JSON with keys: products, parent_company, management, industry, location.\n"
        "- products: concise description of main products/services (1-3 sentences). Don't use marketing language or adjectives. Keep it concise and to the point.\n"
        "- parent_company: name of parent if subsidiary; otherwise null or 'independent'. Do not confuse membership in a trade association or industry group with a parent company.\n"
        "- management: key leadership names and titles (comma-separated). If unknown, null.\n"
        "- industry: primary industry or sector (e.g., 'Software', 'Healthcare', 'Manufacturing', 'Fintech'). Single word or short phrase. If unknown, null.\n"
        "- location: primary business location, typically city and state/country (e.g., 'San Francisco, CA' or 'New York, NY'). If unknown, null.\n"
        "Respond with ONLY JSON. No prose.\n\n"
        f"Website text (may be noisy, extract best you can):\n{context[:context_chars]}"
    )

    try:
        completion = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": "You extract structured facts from noisy web text."},
                {"role": "user", "content": prompt},
            ],
            temperature=0.1,
            max_tokens=max_tokens,
            # Ask the model to return strict JSON if supported
            response_format={"type": "json_object"},
        )
        content = completion.choices[0].message.content or "{}"
        try:
            return json.loads(content)
        except Exception as parse_err:
            log_print("  ⚠️  Model returned non-JSON. Raw content follows:")
            log_print("  --- RAW MODEL OUTPUT START ---")
            # Print only a safe prefix to avoid overly long logs
            log_print((content or "").strip()[:1200])
            if content and len(content) > 1200:
                log_print("  ... [truncated]")
            log_print("  --- RAW MODEL OUTPUT END ---")
            log_print(f"  ❌ JSON parse error: {parse_err}")
            return None
    except Exception as e:
        log_print(f"  ❌ LLM analysis failed: {e}")
        return None


# Rate limiting for Brave Search API - simple wait time between calls
BRAVE_API_RATE_LIMIT = float(os.getenv("BRAVE_API_RATE_LIMIT", "1.0"))
# Safety cap on how many companies we will hit Brave Search for in a single run
BRAVE_COMPANY_LIMIT = int(os.getenv("BRAVE_COMPANY_LIMIT", "250"))


def find_company_url(company_name: str) -> Optional[str]:
    """
    Find company website URL using Brave Search API.
    Returns the most likely website URL for the company.
    Waits BRAVE_API_RATE_LIMIT seconds before making the API call.
    """
    def _is_bad_domain(link: str) -> bool:
        l = (link or "").lower()
        # Prefer official sites; filter obvious directories/social/job boards
        bad = [
            "linkedin.com",
            "facebook.com",
            "twitter.com",
            "x.com",
            "crunchbase.com",
            "wikipedia.org",
            "glassdoor.com",
            "indeed.com",
            "yelp.com",
            "pitchbook.com",
            "zoominfo.com",
            "apollo.io",
        ]
        return any(b in l for b in bad)

    def _pick_first_good(links: List[str]) -> Optional[str]:
        for link in links:
            if not link:
                continue
            if _is_bad_domain(link):
                continue
            if link.startswith(("http://", "https://")):
                return link
        # fallback: first http(s)
        for link in links:
            if link and link.startswith(("http://", "https://")):
                return link
        return None

    # Brave Search API
    brave_api_key = os.getenv("BRAVE_SEARCH_API_KEY")
    if not brave_api_key:
        log_print(f"  ⚠️  No BRAVE_SEARCH_API_KEY found in environment")
        log_print(f"  ❌ Could not find URL for {company_name} (Brave Search API key required)")
        return None
    
    # Simple rate limiting: wait before each API call
    log_print(f"  ⏳ Waiting {BRAVE_API_RATE_LIMIT}s before Brave API call...")
    time.sleep(BRAVE_API_RATE_LIMIT)
    
    try:
        search_url = "https://api.search.brave.com/res/v1/web/search"
        headers = {
            "X-Subscription-Token": brave_api_key,
            "Accept": "application/json",
        }
        params = {
            "q": f"{company_name} official website",
            "count": 10,  # Get top 10 results
        }
        
        resp = requests.get(search_url, headers=headers, params=params, timeout=8)
        if resp.status_code == 200:
            data = resp.json()
            # Brave Search returns results in web.results array
            web_results = data.get("web", {}).get("results", []) or []
            links = [result.get("url", "") for result in web_results]
            picked = _pick_first_good(links)
            if picked:
                log_print(f"  ✅ Found URL via Brave Search: {picked}")
                return picked
            else:
                log_print(f"  ⚠️  Brave Search returned results but none passed filters")
        else:
            log_print(f"  ⚠️  Brave Search API returned status {resp.status_code}: {resp.text[:200]}")
    except Exception as e:
        log_print(f"  ⚠️  Brave Search API failed: {e}")
    
    log_print(f"  ❌ Could not find URL for {company_name}")
    return None


def extract_domain_from_url(url: str) -> str:
    """Extract clean domain from URL (e.g., 'https://www.apple.com' -> 'apple.com')."""
    parsed = urlparse(url)
    domain = parsed.netloc or parsed.path.split('/')[0]
    # Remove www. prefix
    if domain.startswith('www.'):
        domain = domain[4:]
    # Remove port if present
    if ':' in domain:
        domain = domain.split(':')[0]
    return domain.lower()


# Apollo: max people to enrich per company (enrichment consumes credits)
APOLLO_MAX_ENRICH = int(os.getenv("APOLLO_MAX_ENRICH", "5"))
APOLLO_ENRICH_DELAY = float(os.getenv("APOLLO_ENRICH_DELAY", "0.5"))


def _apollo_headers(api_key: str) -> Dict[str, str]:
    return {
        "Cache-Control": "no-cache",
        "Content-Type": "application/json",
        "accept": "application/json",
        "x-api-key": api_key,
    }


def apollo_search_people(domain: str, api_key: str) -> List[Dict]:
    """
    People API Search by organization domain.
    Returns people where email_status is not 'unavailable'.
    See: https://docs.apollo.io/reference/people-api-search
    """
    log_print(f"  [Apollo] People Search: domain={domain}")
    try:
        url = "https://api.apollo.io/api/v1/mixed_people/api_search"
        body = {"q_organization_domains_list": [domain], "per_page": 25}
        resp = requests.post(
            url, headers=_apollo_headers(api_key), json=body, timeout=15
        )
        log_print(f"  [Apollo] People Search response status={resp.status_code}")
        if resp.status_code != 200:
            log_print(f"  ⚠️  Apollo People Search returned {resp.status_code}")
            try:
                log_print(f"  [Apollo] Response body (first 300 chars): {resp.text[:300]}")
            except Exception:
                pass
            return []
        data = resp.json()
        people = data.get("people") or data.get("contacts") or []
        if not people and isinstance(data.get("data"), list):
            people = data["data"]
        raw_count = len(people) if isinstance(people, list) else 0
        log_print(f"  [Apollo] People Search: raw people count={raw_count}, top-level keys={list(data.keys())}")
        # Filter: only include people where email is not unavailable
        result = []
        for p in people:
            if not isinstance(p, dict):
                continue
            email_status = (p.get("email_status") or "").lower()
            if email_status == "unavailable":
                continue
            result.append(p)
        log_print(f"  [Apollo] After filtering email_status != 'unavailable': {len(result)} people")
        if raw_count > 0 and len(result) == 0:
            sample = people[0] if people else {}
            log_print(f"  [Apollo] Sample person keys: {list(sample.keys())}, email_status={sample.get('email_status')}")
        return result
    except Exception as e:
        log_print(f"  ⚠️  Apollo People Search failed: {e}")
        return []


def apollo_enrich_person(
    api_key: str,
    first_name: str,
    last_name: str,
    domain: str,
    person_id: Optional[str] = None,
) -> Optional[Dict]:
    """
    People Enrichment: get full name and email by id (preferred) or by first_name + last_name + domain.
    See: https://docs.apollo.io/reference/people-enrichment
    """
    if person_id:
        log_print(f"  [Apollo] Enrich by id={person_id!r}")
    else:
        log_print(f"  [Apollo] Enrich: first_name={first_name!r}, last_name={last_name!r}, domain={domain!r}")
    try:
        url = "https://api.apollo.io/api/v1/people/match"
        if person_id:
            body = {"id": person_id}
        else:
            body = {
                "first_name": first_name,
                "last_name": last_name,
                "domain": domain,
            }
        resp = requests.post(
            url, headers=_apollo_headers(api_key), json=body, timeout=15
        )
        log_print(f"  [Apollo] Enrich response status={resp.status_code}")
        if resp.status_code != 200:
            try:
                log_print(f"  [Apollo] Enrich error body (first 300 chars): {resp.text[:300]}")
            except Exception:
                pass
            return None
        data = resp.json()
        person = data.get("person")
        if not person:
            log_print(f"  [Apollo] Enrich: no 'person' in response, keys={list(data.keys())}")
            try:
                log_print(f"  [Apollo] Enrich response (first 400 chars): {json.dumps(data)[:400]}")
            except Exception:
                pass
            return None
        email = person.get("email") or ""
        log_print(f"  [Apollo] Enrich OK: email={email[:50] + '...' if len(email) > 50 else email or '(none)'}")
        return person
    except Exception as e:
        log_print(f"  [Apollo] Enrich exception: {e}")
        return None


def apollo_search_organization(domain: str, api_key: str) -> Optional[Dict]:
    """
    Organization API Search by domain.
    Returns organization data including estimated_num_employees.
    See: https://docs.apollo.io/reference/organization-search
    """
    log_print(f"  [Apollo] Organization Search: domain={domain}")
    try:
        url = "https://api.apollo.io/api/v1/mixed_companies/search"
        body = {"q_organization_domains_list": [domain], "per_page": 1}
        resp = requests.post(
            url, headers=_apollo_headers(api_key), json=body, timeout=15
        )
        log_print(f"  [Apollo] Organization Search response status={resp.status_code}")
        if resp.status_code != 200:
            log_print(f"  ⚠️  Apollo Organization Search returned {resp.status_code}")
            try:
                log_print(f"  [Apollo] Response body (first 300 chars): {resp.text[:300]}")
            except Exception:
                pass
            return None
        data = resp.json()
        log_print(f"  [Apollo] Organization Search response keys: {list(data.keys())}")
        organizations = data.get("organizations") or data.get("companies") or []
        if not organizations and isinstance(data.get("data"), list):
            organizations = data["data"]
        if not organizations:
            log_print(f"  [Apollo] No organizations found for domain={domain}")
            log_print(f"  [Apollo] Response data keys: {list(data.keys())}")
            if isinstance(data.get("organizations"), list):
                log_print(f"  [Apollo] organizations list length: {len(data.get('organizations', []))}")
            if isinstance(data.get("companies"), list):
                log_print(f"  [Apollo] companies list length: {len(data.get('companies', []))}")
            return None
        org = organizations[0] if isinstance(organizations, list) else organizations
        org_name = org.get('name', 'Unknown') if isinstance(org, dict) else 'Unknown'
        org_id = org.get('id') if isinstance(org, dict) else None
        log_print(f"  [Apollo] Organization found: {org_name} (id={org_id})")
        if isinstance(org, dict):
            # Only check for estimated_num_employees (the only field we want)
            estimated_employees = org.get('estimated_num_employees')
            if estimated_employees:
                if isinstance(estimated_employees, (int, float)) and estimated_employees > 0:
                    log_print(f"  [Apollo] Found estimated_num_employees: {int(estimated_employees)}")
                elif isinstance(estimated_employees, str):
                    num_match = re.search(r'(\d+)', str(estimated_employees))
                    if num_match:
                        log_print(f"  [Apollo] Found estimated_num_employees: {num_match.group(1)}")
            else:
                log_print(f"  [Apollo] estimated_num_employees not found in search result")
        return org
    except Exception as e:
        log_print(f"  ⚠️  Apollo Organization Search failed: {e}")
        return None


def apollo_enrich_organization(org_id: str = None, domain: str = None, api_key: str = None) -> Optional[Dict]:
    """
    Organization Enrichment API to get detailed company data including employee count.
    Domain is required by the API.
    See: https://docs.apollo.io/reference/organization-enrichment
    """
    if not domain:
        log_print(f"  ⚠️  Domain is required for organization enrichment")
        return None
    if not api_key:
        api_key = os.getenv("APOLLO_API_KEY")
    if not api_key:
        log_print(f"  ⚠️  No APOLLO_API_KEY found in environment")
        return None
    
    log_print(f"  [Apollo] Enriching organization: domain={domain}")
    # Small delay to avoid rate limiting
    time.sleep(APOLLO_ENRICH_DELAY)
    try:
        url = "https://api.apollo.io/api/v1/organizations/enrich"
        params = {"domain": domain}
        if org_id:
            params["id"] = org_id  # Include id if available, but domain is required
        resp = requests.get(
            url, headers=_apollo_headers(api_key), params=params, timeout=15
        )
        log_print(f"  [Apollo] Organization Enrichment response status={resp.status_code}")
        if resp.status_code != 200:
            log_print(f"  ⚠️  Apollo Organization Enrichment returned {resp.status_code}")
            try:
                log_print(f"  [Apollo] Response body (first 500 chars): {resp.text[:500]}")
            except Exception:
                pass
            return None
        data = resp.json()
        log_print(f"  [Apollo] Enrichment response keys: {list(data.keys())}")
        org = data.get("organization") or data.get("company") or data
        if isinstance(org, dict):
            org_name = org.get('name', 'Unknown')
            log_print(f"  [Apollo] Enriched organization: {org_name}")
            # Only check for estimated_num_employees (the only field we want)
            estimated_employees = org.get('estimated_num_employees')
            if estimated_employees:
                if isinstance(estimated_employees, (int, float)) and estimated_employees > 0:
                    log_print(f"  [Apollo] Found estimated_num_employees in enriched data: {int(estimated_employees)}")
                elif isinstance(estimated_employees, str):
                    num_match = re.search(r'(\d+)', str(estimated_employees))
                    if num_match:
                        log_print(f"  [Apollo] Found estimated_num_employees in enriched data: {num_match.group(1)}")
            else:
                log_print(f"  [Apollo] estimated_num_employees not found in enriched data")
        return org
    except Exception as e:
        log_print(f"  ⚠️  Apollo Organization Enrichment failed: {e}")
        import traceback
        log_print(f"  [Apollo] Traceback: {traceback.format_exc()}")
        return None


def fetch_apollo_people(domain: str) -> Optional[List[Dict]]:
    """
    1) People API Search by organization domain (company URL).
    2) Filter so email_status is not 'unavailable'.
    3) People Enrichment to get email for each (up to APOLLO_MAX_ENRICH).
    Returns a list of contact dicts: first_name, last_name, title, email, linkedin_url.
    """
    api_key = os.getenv("APOLLO_API_KEY")
    if not api_key:
        log_print(f"  ⚠️  No APOLLO_API_KEY found in environment")
        return None

    log_print(f"  [Apollo] Starting fetch for domain={domain} (max_enrich={APOLLO_MAX_ENRICH})")
    people = apollo_search_people(domain, api_key)
    if not people:
        log_print(f"  ⚠️  Apollo: no people with available email status for {domain}")
        return None

    log_print(f"  [Apollo] Enriching up to {APOLLO_MAX_ENRICH} people (delay={APOLLO_ENRICH_DELAY}s between calls)")
    contacts: List[Dict[str, Optional[str]]] = []
    seen = set()
    for i, p in enumerate(people[: APOLLO_MAX_ENRICH * 2]):
        if len(contacts) >= APOLLO_MAX_ENRICH:
            break
        first = (p.get("first_name") or "").strip()
        if not first and p.get("name"):
            parts = (p.get("name") or "").strip().split()
            first = parts[0] if parts else ""
        last_obfuscated = (p.get("last_name") or p.get("last_name_obfuscated") or "").strip()
        title = (p.get("title") or "").strip()
        person_id = (p.get("id") or "").strip() or None
        
        time.sleep(APOLLO_ENRICH_DELAY)
        enriched = apollo_enrich_person(api_key, first, last_obfuscated, domain, person_id=person_id)
        
        # Use enriched person for full name and email when available (search often has obfuscated last_name only)
        if enriched:
            # Always prefer enriched data - it has full names, not obfuscated
            enriched_first = (enriched.get("first_name") or "").strip()
            enriched_last = (enriched.get("last_name") or "").strip()
            enriched_title = (enriched.get("title") or "").strip()
            enriched_email = (enriched.get("email") or "").strip() or None
            enriched_linkedin = (enriched.get("linkedin_url") or "").strip() or None
            
            # Use enriched names if available, otherwise fall back to search result
            first = enriched_first if enriched_first else first
            last = enriched_last if enriched_last else last_obfuscated
            title = enriched_title if enriched_title else title
            email = enriched_email
            linkedin_url = enriched_linkedin
            
            # Log with the full name after enrichment
            log_print(f"  [Apollo] Enriching person {len(contacts) + 1}/{APOLLO_MAX_ENRICH}: {first} {last}")
        else:
            # Fallback to obfuscated name if enrichment failed
            last = last_obfuscated
            email = None
            linkedin_url = None
            # Log with obfuscated name only if enrichment failed
            log_print(f"  [Apollo] Enriching person {len(contacts) + 1}/{APOLLO_MAX_ENRICH}: {first} {last} (enrichment failed)")
        
        # Check for duplicates using the final name (enriched if available)
        key = (first.lower(), last.lower())
        if key in seen or not first:
            log_print(f"  [Apollo] Skip person (duplicate or no first name): first={first!r}, last={last!r}")
            continue
        seen.add(key)
        
        contact = {
            "first_name": first or None,
            "last_name": last or None,
            "last_initial": (last[0].upper() if last else None),
            "title": title or None,
            "email": email,
            "linkedin_url": linkedin_url,
        }
        contacts.append(contact)

    if not contacts:
        log_print(f"  [Apollo] No contacts built for {domain}")
        return None
    log_print(f"  ✅ Apollo: {len(contacts)} contact(s) for {domain}")
    return contacts


def fetch_apollo_organization(domain: str) -> Optional[Dict]:
    """
    Fetch organization data from Apollo API by domain.
    First searches for the organization, then enriches it to get detailed data including employee count.
    Returns organization dict with estimated_num_employees and other company data.
    """
    api_key = os.getenv("APOLLO_API_KEY")
    if not api_key:
        log_print(f"  ⚠️  No APOLLO_API_KEY found in environment")
        return None
    
    log_print(f"  [Apollo] Fetching organization data for domain={domain}")
    org = apollo_search_organization(domain, api_key)
    if not org or not isinstance(org, dict):
        return None
    
    # Only extract estimated_num_employees to save credits
    # Check search result first - if found, skip enrichment entirely
    employees = None
    estimated_employees = org.get("estimated_num_employees")
    if estimated_employees:
        if isinstance(estimated_employees, (int, float)) and estimated_employees > 0:
            employees = int(estimated_employees)
        elif isinstance(estimated_employees, str):
            num_match = re.search(r'(\d+)', estimated_employees)
            if num_match:
                employees = int(num_match.group(1))
    
    # Only try enrichment if estimated_num_employees not found in search result
    # This avoids unnecessary enrichment calls and credit usage
    if not employees:
        org_id = org.get("id")
        if org_id and domain:
            log_print(f"  [Apollo] estimated_num_employees not in search result, trying enrichment...")
            enriched_org = apollo_enrich_organization(org_id=org_id, domain=domain, api_key=api_key)
            if enriched_org and isinstance(enriched_org, dict):
                # Only extract estimated_num_employees from enriched data (ignore growth fields)
                enriched_estimated = enriched_org.get("estimated_num_employees")
                if enriched_estimated:
                    if isinstance(enriched_estimated, (int, float)) and enriched_estimated > 0:
                        employees = int(enriched_estimated)
                    elif isinstance(enriched_estimated, str):
                        num_match = re.search(r'(\d+)', enriched_estimated)
                        if num_match:
                            employees = int(num_match.group(1))
    
    # Return minimal dict with only estimated_num_employees (no growth fields or other data)
    if employees:
        log_print(f"  ✅ Apollo: Found estimated_num_employees={employees} for {domain}")
        return {"estimated_num_employees": employees}
    else:
        log_print(f"  ⚠️  Apollo: estimated_num_employees not found for {domain}")
        return None


def score_contact_title(title: Optional[str]) -> int:
    """
    Heuristic scoring for contact job titles so we can prioritize
    CEO / Founder / President, then C‑level, then VP/Head, then Director/Manager.
    Higher score = higher priority.
    """
    if not title:
        return 0
    t = title.lower()
    score = 0

    # Very top-tier decision makers
    if any(
        kw in t
        for kw in [
            "chief executive officer",
            " ceo",
            "ceo ",
            "founder",
            "co-founder",
            "co founder",
            "president",
            "owner",
            "co-owner",
            "co owner",
            "managing partner",
            "general partner",
        ]
    ):
        score += 100

    # Other C-level execs
    if any(
        kw in t
        for kw in [
            "chief ",
            " cfo",
            " coo",
            " cto",
            " cio",
            " cpo",
            " cro",
            " cmo",
            "chief technology officer",
            "chief financial officer",
            "chief operating officer",
            "chief marketing officer",
            "chief revenue officer",
            "chief information officer",
        ]
    ):
        score += 80

    # VP-level
    if any(
        kw in t
        for kw in [
            "vp ",
            " vp,",
            "svp",
            "evp",
            "vice president",
            "vice-president",
        ]
    ):
        score += 60

    # "Head of ..." roles
    if "head of" in t or t.startswith("head,"):
        score += 50

    # Director / Manager tiers
    if "director" in t:
        score += 40
    if "manager" in t:
        score += 30

    # Senior individual contributors / partners
    if any(kw in t for kw in ["principal", "lead", "partner"]):
        score += 20

    return score


def normalize_result(company: str, url: str, heuristics: Dict[str, Optional[str]], llm: Optional[Dict[str, Optional[str]]], pages_crawled: List[str], apollo_data: Optional[List[Dict]] = None, apollo_org_data: Optional[Dict] = None) -> Dict[str, Optional[str]]:
    result: Dict[str, Optional[str]] = {
        "company": company,
        "url": url,
        "products": None,
        "parent_company": None,
        "management": None,
        "industry": None,
        "location": None,
        "sources": "heuristics",
        "pages_crawled": ", ".join(pages_crawled[:10]) if pages_crawled else None,
        "Apollo_Contacts": None,
        "apollo_people_names": None,
        "headcount": None,
        "employees": None,
    }

    if heuristics.get("products_raw"):
        result["products"] = heuristics["products_raw"]
    if heuristics.get("parent_company_raw"):
        # try to capture a short phrase that looks like the parent
        m = re.search(r"(subsidiary of|part of|division of|member of)\s+([A-Z][\w& .,\-]+)", heuristics["parent_company_raw"], re.I)
        if m:
            result["parent_company"] = m.group(2).strip()
        else:
            result["parent_company"] = heuristics["parent_company_raw"]
    if heuristics.get("management_raw"):
        # extract lines with typical titles
        lines = [ln for ln in heuristics["management_raw"].split("\n") if ln.strip()]
        candidates = [
            ln for ln in lines if re.search(r"\b(ceo|cfo|coo|cto|president|vp|founder|head of|chief)\b", ln, re.I)
        ]
        if candidates:
            result["management"] = "; ".join(candidates[:8])

    if llm:
        # Prefer LLM concise outputs if available
        result["products"] = llm.get("products") or result["products"]
        result["parent_company"] = llm.get("parent_company") or result["parent_company"]
        result["management"] = llm.get("management") or result["management"]
        result["industry"] = llm.get("industry") or result["industry"]
        result["location"] = llm.get("location") or result["location"]
        result["sources"] = "heuristics+llm"

    # Apollo data is now a list of contact dicts (first_name, last_name, title, email, linkedin_url)
    if apollo_data and isinstance(apollo_data, list):
        try:
            apollo_contacts = []
            names = []
            # Sort contacts so that C‑suite / founders / presidents are first,
            # then VP/Head, then Director/Manager, etc.
            def _contact_sort_key(c: Dict) -> int:
                title = (c.get("title") or "").strip()
                base_score = score_contact_title(title)
                has_email = 1 if (c.get("email") or "").strip() else 0
                # Weight title much more heavily than email presence,
                # but still prefer contacts where we have an actual email.
                return base_score * 10 + has_email

            for c in sorted(apollo_data, key=_contact_sort_key, reverse=True):
                if not isinstance(c, dict):
                    continue
                first_name = (c.get("first_name") or "").strip()
                if not first_name:
                    continue
                last_name = (c.get("last_name") or "").strip()
                last_initial = (c.get("last_initial") or (last_name[0].upper() if last_name else None))
                title = (c.get("title") or "").strip() or None
                email = (c.get("email") or "").strip() or None
                linkedin_url = (c.get("linkedin_url") or "").strip() or None
                contact = {
                    "first_name": first_name,
                    "last_name": last_name or None,
                    "last_initial": last_initial,
                    "title": title,
                    "email": email,
                    "linkedin_url": linkedin_url,
                }
                apollo_contacts.append(contact)
                if last_name:
                    names.append(f"{first_name} {last_name}")
                elif last_initial:
                    names.append(f"{first_name} {last_initial}.")
                else:
                    names.append(first_name)
            if apollo_contacts:
                result["Apollo_Contacts"] = json.dumps(apollo_contacts, ensure_ascii=False)
            if names:
                result["apollo_people_names"] = "; ".join(names[:50])
        except Exception as e:
            log_print(f"  ⚠️  Error parsing Apollo contacts: {e}")

    # Extract only estimated_num_employees from Apollo organization data
    if apollo_org_data and isinstance(apollo_org_data, dict):
        try:
            estimated_employees = apollo_org_data.get("estimated_num_employees")
            if estimated_employees:
                # Convert to int if it's a number
                if isinstance(estimated_employees, (int, float)) and estimated_employees > 0:
                    result["headcount"] = int(estimated_employees)
                    result["employees"] = int(estimated_employees)
                    log_print(f"  ✅ Extracted estimated_num_employees from Apollo: {result['headcount']}")
                elif isinstance(estimated_employees, str):
                    # Try to extract number from string
                    num_match = re.search(r'(\d+)', str(estimated_employees))
                    if num_match:
                        result["headcount"] = int(num_match.group(1))
                        result["employees"] = int(num_match.group(1))
                        log_print(f"  ✅ Extracted estimated_num_employees from Apollo (string): {result['headcount']}")
            else:
                log_print(f"  ⚠️  estimated_num_employees not found in Apollo org data")
        except Exception as e:
            log_print(f"  ⚠️  Error extracting estimated_num_employees from Apollo org data: {e}")

    return result


def ensure_abs_path(path: str) -> str:
    return os.path.abspath(path)


def main():
    parser = argparse.ArgumentParser(description="Crawl company websites and extract info")
    parser.add_argument("--limit", type=int, default=250, help="Max number of companies to process (0 = all)")
    parser.add_argument("--crawl-all", action="store_true", help="Crawl entire site (overrides depth/pages)")
    parser.add_argument("--max-pages", type=int, default=6, help="Maximum pages per site")
    parser.add_argument("--max-depth", type=int, default=1, help="Maximum crawl depth per site")
    parser.add_argument("--delay", type=float, default=0.5, help="Delay between requests in seconds")
    parser.add_argument("--render-js", action="store_true", help="Use Playwright to render JavaScript")
    parser.add_argument("--llm-model", type=str, default="gpt-4o-mini", help="OpenAI model for summarization")
    parser.add_argument("--llm-max-tokens", type=int, default=800, help="Max tokens for LLM response")
    parser.add_argument("--llm-context-chars", type=int, default=12000, help="Max characters of context to send to LLM")
    parser.add_argument("--input", type=str, help="Input CSV file path")
    parser.add_argument("--output-dir", type=str, help="Output directory for results")
    parser.add_argument("--output-jsonl", type=str, help="Optional exact output JSONL file path")
    parser.add_argument("--output-csv", type=str, help="Optional exact output CSV file path")
    args = parser.parse_args()

    # Use provided input or default (relative to script dir)
    if args.input:
        csv_input = ensure_abs_path(args.input)
    else:
        csv_input = ensure_abs_path(os.path.join(_SCRIPT_DIR, "files", "Test CSV.csv"))
    
    # Use provided output directory or default (relative to script dir)
    if args.output_dir:
        output_dir = ensure_abs_path(args.output_dir)
    else:
        output_dir = ensure_abs_path(os.path.join(_SCRIPT_DIR, "output"))
    
    os.makedirs(output_dir, exist_ok=True)

    # Generate unique output filenames with timestamp unless explicitly provided
    timestamp = int(time.time() * 1000)
    out_jsonl = ensure_abs_path(args.output_jsonl) if args.output_jsonl else os.path.join(output_dir, f"company_info_{timestamp}.jsonl")
    out_csv = ensure_abs_path(args.output_csv) if args.output_csv else os.path.join(output_dir, f"company_info_{timestamp}.csv")

    companies = read_companies_from_csv(csv_input)
    if args.limit and args.limit > 0:
        companies = companies[:args.limit]
    log_print(f"Found {len(companies)} companies to process (limit={args.limit})")

    # Look up URLs for companies that don't have them
    companies_with_urls: List[Tuple[str, str]] = []
    brave_lookups = 0
    for company, url in companies:
        if url:
            companies_with_urls.append((company, url))
        else:
            if BRAVE_COMPANY_LIMIT and brave_lookups >= BRAVE_COMPANY_LIMIT:
                log_print(f"  ⚠️  Brave Search lookup limit ({BRAVE_COMPANY_LIMIT}) reached; skipping URL lookup for {company}")
                continue
            brave_lookups += 1
            log_print(f"\n🔍 Looking up URL for: {company}")
            found_url = find_company_url(company)
            if found_url:
                companies_with_urls.append((company, found_url))
            else:
                log_print(f"  ⚠️  Skipping {company} - no URL found")
    
    if not companies_with_urls:
        log_print("❌ No companies with valid URLs to process")
        return

    headers = [
        "company", "url", "products", "parent_company", "management", "industry", "location", "sources", "pages_crawled",
        "headcount", "employees",
        "Apollo_Contacts", "apollo_people_names"
    ]

    processed = 0
    log_print(f"\n📝 Writing results incrementally to:")
    log_print(f"  - {out_jsonl}")
    log_print(f"  - {out_csv}")

    # Stream results to disk per company so partial progress is preserved even if the process exits early.
    with open(out_jsonl, "w", encoding="utf-8") as jf, open(out_csv, "w", newline="", encoding="utf-8") as cf:
        writer = csv.writer(cf)
        writer.writerow(headers)
        cf.flush()

        for i, (company, url) in enumerate(companies_with_urls, 1):
            log_print(f"\n[{i}/{len(companies)}] Processing: {company}")
            log_print(f"  URL: {url}")
            log_print(f"  Crawling website...")
            max_pages = args.max_pages
            max_depth = args.max_depth
            if args.crawl_all:
                max_pages = args.max_pages
                max_depth = args.max_depth
            ordered_urls, pages_html = crawl_site(
                url,
                max_pages=max_pages,
                max_depth=max_depth,
                request_delay=args.delay,
                render_js=bool(args.render_js),
            )
            log_print(f"  Crawled {len(pages_html)} pages: {', '.join(ordered_urls[:3])}{'...' if len(ordered_urls) > 3 else ''}")

            if not pages_html:
                log_print(f"  ❌ Failed to crawl any pages")
                rec = {
                    "company": company,
                    "url": url,
                    "products": None,
                    "parent_company": None,
                    "management": None,
                    "industry": None,
                    "location": None,
                    "sources": "unreachable",
                    "pages_crawled": None,
                    "Apollo_Contacts": None,
                    "apollo_people_names": None,
                    "headcount": None,
                    "employees": None,
                }
            else:
                log_print(f"  Extracting information...")
                heur = aggregate_extractions(pages_html)

                log_print(f"  Running LLM analysis...")
                # Run LLM and Apollo in parallel to save time
                import concurrent.futures
                domain = extract_domain_from_url(url)
                with concurrent.futures.ThreadPoolExecutor(max_workers=3) as executor:
                    llm_future = executor.submit(
                        llm_summarize,
                        heur.get("page_text_sample") or "",
                        company,
                        model=args.llm_model,
                        max_tokens=args.llm_max_tokens,
                        context_chars=args.llm_context_chars,
                    )
                    apollo_people_future = executor.submit(fetch_apollo_people, domain)
                    apollo_org_future = executor.submit(fetch_apollo_organization, domain)

                    llm = llm_future.result()
                    apollo_data = apollo_people_future.result()
                    apollo_org_data = apollo_org_future.result()

                if llm:
                    log_print(f"  ✅ LLM analysis complete")
                else:
                    log_print(f"  ⚠️  LLM analysis skipped (no API key or error)")

                if apollo_data:
                    log_print(f"  ✅ Apollo people data retrieved")
                else:
                    log_print(f"  ⚠️  Apollo people data skipped (no API key or error)")

                if apollo_org_data:
                    log_print(f"  ✅ Apollo organization data retrieved")
                else:
                    log_print(f"  ⚠️  Apollo organization data skipped (no API key or error)")

                rec = normalize_result(company, url, heur, llm, ordered_urls, apollo_data, apollo_org_data)

            # Write JSONL + CSV row immediately
            jf.write(json.dumps(rec, ensure_ascii=False) + "\n")
            jf.flush()
            writer.writerow([
                rec.get("company"),
                rec.get("url"),
                rec.get("products"),
                rec.get("parent_company"),
                rec.get("management"),
                rec.get("industry"),
                rec.get("location"),
                rec.get("sources"),
                rec.get("pages_crawled"),
                rec.get("headcount"),
                rec.get("employees"),
                rec.get("Apollo_Contacts"),
                rec.get("apollo_people_names"),
            ])
            cf.flush()

            processed += 1
            log_print(f"  ✅ Completed: {company}")

    log_print(f"✅ All done! Results saved to:")
    log_print(f"  - {out_jsonl}")
    log_print(f"  - {out_csv}")


if __name__ == "__main__":
    main()

