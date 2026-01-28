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

# Load .env so OPENAI_API_KEY is available without shell exports
try:
    from dotenv import load_dotenv  # type: ignore
    _REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    _ENV_PATH = os.path.join(_REPO_ROOT, ".env")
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


def fetch_apollo_people(domain: str) -> Optional[Dict]:
    """Fetch people data from Apollo.io API for a given domain."""
    api_key = os.getenv("APOLLO_API_KEY")
    if not api_key:
        print(f"  ⚠️  No APOLLO_API_KEY found in environment")
        return None

    try:
        url = f"https://api.apollo.io/api/v1/mixed_people/api_search?q_organization_domains_list[]={domain}"
        headers = {
            "Cache-Control": "no-cache",
            "Content-Type": "application/json",
            "accept": "application/json",
            "x-api-key": api_key,
        }
        
        resp = requests.post(url, headers=headers, timeout=5)  # Reduced from 15s to 5s for faster processing
        if resp.status_code == 200:
            return resp.json()
        else:
            print(f"  ⚠️  Apollo API returned status {resp.status_code}")
            return None
    except Exception as e:
        print(f"  ⚠️  Apollo API request failed: {e}")
        return None


def normalize_result(company: str, url: str, heuristics: Dict[str, Optional[str]], llm: Optional[Dict[str, Optional[str]]], pages_crawled: List[str], apollo_data: Optional[Dict] = None) -> Dict[str, Optional[str]]:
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

    # Parse Apollo data if available
    if apollo_data:
        try:
            # Extract people from Apollo response
            people = apollo_data.get("people", [])
            if not people:
                # Try alternative structure
                people = apollo_data.get("data", {}).get("people", [])
            
            # Filter to only include people with email information (if available)
            people_with_email = [p for p in people if p.get("has_email") is True]
            if people_with_email:
                selected_people = people_with_email
            else:
                # Fallback: take the top two people even if no email info
                selected_people = people[:2]
            
            # Build Apollo_Contacts array and legacy names in a single loop
            apollo_contacts = []
            names = []
            for person in selected_people:
                first_name = person.get("first_name", "").strip()
                last_name_obfuscated = person.get("last_name_obfuscated", "").strip()
                title = person.get("title", "").strip()
                
                # Extract last initial from obfuscated last name (first character)
                last_initial = ""
                if last_name_obfuscated:
                    last_initial = last_name_obfuscated[0].upper()
                
                # Only process if we have at least a first name
                if first_name:
                    # Build Apollo_Contacts entry
                    contact = {
                        "first_name": first_name,
                        "last_initial": last_initial,
                        "title": title if title else None
                    }
                    apollo_contacts.append(contact)
                    
                    # Build legacy display name like "Carrie G."
                    if last_name_obfuscated:
                        names.append(f"{first_name} {last_initial}.")
            
            # Store as JSON string in Apollo_Contacts field
            if apollo_contacts:
                result["Apollo_Contacts"] = json.dumps(apollo_contacts, ensure_ascii=False)
            
            # Keep legacy field for backward compatibility
            if names:
                result["apollo_people_names"] = "; ".join(names[:50])  # Limit to 50 people
        except Exception as e:
            print(f"  ⚠️  Error parsing Apollo data: {e}")

    return result


def ensure_abs_path(path: str) -> str:
    return os.path.abspath(path)


def main():
    parser = argparse.ArgumentParser(description="Crawl company websites and extract info")
    parser.add_argument("--limit", type=int, default=5, help="Max number of companies to process (0 = all)")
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
    args = parser.parse_args()

    # Use provided input or default
    if args.input:
        csv_input = ensure_abs_path(args.input)
    else:
        csv_input = ensure_abs_path(os.path.join("in_progress", "files", "Test CSV.csv"))
    
    # Use provided output directory or default
    if args.output_dir:
        output_dir = ensure_abs_path(args.output_dir)
    else:
        output_dir = ensure_abs_path(os.path.join("in_progress", "output"))
    
    # Generate unique output filenames with timestamp
    timestamp = int(time.time() * 1000)
    out_jsonl = os.path.join(output_dir, f"company_info_{timestamp}.jsonl")
    out_csv = os.path.join(output_dir, f"company_info_{timestamp}.csv")

    companies = read_companies_from_csv(csv_input)
    if args.limit and args.limit > 0:
        companies = companies[:args.limit]
    log_print(f"Found {len(companies)} companies to process (limit={args.limit})")

    # Look up URLs for companies that don't have them
    companies_with_urls: List[Tuple[str, str]] = []
    for company, url in companies:
        if url:
            companies_with_urls.append((company, url))
        else:
            log_print(f"\n🔍 Looking up URL for: {company}")
            found_url = find_company_url(company)
            if found_url:
                companies_with_urls.append((company, found_url))
            else:
                log_print(f"  ⚠️  Skipping {company} - no URL found")
    
    if not companies_with_urls:
        log_print("❌ No companies with valid URLs to process")
        return

    os.makedirs(output_dir, exist_ok=True)

    results: List[Dict[str, Optional[str]]] = []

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
            results.append(
                {
                    "company": company,
                    "url": url,
                    "products": None,
                    "parent_company": None,
                    "management": None,
                    "sources": "unreachable",
                    "pages_crawled": None,
                }
            )
            continue

        log_print(f"  Extracting information...")
        heur = aggregate_extractions(pages_html)
        
        log_print(f"  Running LLM analysis...")
        # Run LLM and Apollo in parallel to save time
        import concurrent.futures
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
            llm_future = executor.submit(
                llm_summarize,
                heur.get("page_text_sample") or "",
                company,
                model=args.llm_model,
                max_tokens=args.llm_max_tokens,
                context_chars=args.llm_context_chars,
            )
            domain = extract_domain_from_url(url)
            apollo_future = executor.submit(fetch_apollo_people, domain)
            
            llm = llm_future.result()
            apollo_data = apollo_future.result()
        
        if llm:
            log_print(f"  ✅ LLM analysis complete")
        else:
            log_print(f"  ⚠️  LLM analysis skipped (no API key or error)")
        
        if apollo_data:
            log_print(f"  ✅ Apollo data retrieved")
        else:
            log_print(f"  ⚠️  Apollo data skipped (no API key or error)")
        results.append(normalize_result(company, url, heur, llm, ordered_urls, apollo_data))
        log_print(f"  ✅ Completed: {company}")

    log_print(f"\n📝 Writing results...")
    # Write JSONL
    with open(out_jsonl, "w", encoding="utf-8") as jf:
        for rec in results:
            jf.write(json.dumps(rec, ensure_ascii=False) + "\n")

    # Write CSV
    with open(out_csv, "w", newline="", encoding="utf-8") as cf:
        writer = csv.writer(cf)
        writer.writerow([
            "company", "url", "products", "parent_company", "management", "industry", "location", "sources", "pages_crawled",
            "Apollo_Contacts", "apollo_people_names"
        ])
        for rec in results:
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
                rec.get("Apollo_Contacts"),
                rec.get("apollo_people_names"),
            ])
    
    log_print(f"✅ All done! Results saved to:")
    log_print(f"  - {out_jsonl}")
    log_print(f"  - {out_csv}")


if __name__ == "__main__":
    main()

