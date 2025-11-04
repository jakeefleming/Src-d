import os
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


def read_companies_from_csv(csv_path: str) -> List[Tuple[str, str]]:
    companies: List[Tuple[str, str]] = []
    with open(csv_path, newline="", encoding="utf-8") as f:
        reader = csv.reader(f)
        for row in reader:
            if not row or len(row) < 2:
                continue
            name = row[0].strip()
            url = row[1].strip()
            if name and url:
                companies.append((name, url))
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


def llm_summarize(context: str, company_name: str) -> Optional[Dict[str, Optional[str]]]:
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        print(f"No OPENAI_API_KEY found in environment")
        return None

    try:
        import openai  # type: ignore
    except Exception as e:
        print(f"OpenAI SDK not installed: {e}")
        return None

    client = openai.OpenAI(api_key=api_key)
    prompt = f"""
        You are an information extraction model. Extract structured company information from noisy website HTML.

        Company: {company_name}

        Return **only valid JSON** following this exact schema:
        {{
        "company_overview": "string, concise 1–3 sentence description of main business, products, or services.",
        "product_list": ["list", "of", "concise", "product/service", "names"],
        "parent_company": "string (name of parent company) or null if independent.",
        "management": ["Name (Title)", "Name (Title)"] or null
        }}

        Guidelines:
        - Ignore menus, navigation links, cookie banners, blog posts, and unrelated text.
        - Be factual; do not hallucinate or infer information not in the text.
        - For 'parent_company', include only true corporate ownership relationships, not partnerships or associations.
        - Keep product names short and businesslike (no marketing adjectives).
        - If any section is missing or uncertain, return null or an empty list.
        - Do not include any prose, explanation, or Markdown — only JSON.

        Website HTML content (may be truncated and noisy):
        {context[:12000]}
        """
        
    try:
        completion = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": "You extract structured facts from noisy web text."},
                {"role": "user", "content": prompt},
            ],
            temperature=0.2,
            max_tokens=400,
            # Ask the model to return strict JSON if supported
            response_format={"type": "json_object"},
        )
        content = completion.choices[0].message.content or "{}"
        try:
            return json.loads(content)
        except Exception as parse_err:
            print("  ⚠️  Model returned non-JSON. Raw content follows:")
            print("  --- RAW MODEL OUTPUT START ---")
            # Print only a safe prefix to avoid overly long logs
            print((content or "").strip()[:1200])
            if content and len(content) > 1200:
                print("  ... [truncated]")
            print("  --- RAW MODEL OUTPUT END ---")
            print(f"  ❌ JSON parse error: {parse_err}")
            return None
    except Exception as e:
        print(f"  ❌ LLM analysis failed: {e}")
        return None


def normalize_result(company: str, url: str, heuristics: Dict[str, Optional[str]], llm: Optional[Dict[str, Optional[str]]], pages_crawled: List[str]) -> Dict[str, Optional[str]]:
    result: Dict[str, Optional[str]] = {
        "company": company,
        "url": url,
        "products": None,
        "parent_company": None,
        "management": None,
        "sources": "heuristics",
        "pages_crawled": ", ".join(pages_crawled[:10]) if pages_crawled else None,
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
        result["sources"] = "heuristics+llm"

    return result


def ensure_abs_path(path: str) -> str:
    return os.path.abspath(path)


def main():
    parser = argparse.ArgumentParser(description="Crawl company websites and extract info")
    parser.add_argument("--limit", type=int, default=5, help="Max number of companies to process (0 = all)")
    parser.add_argument("--crawl-all", action="store_true", help="Crawl entire site (overrides depth/pages)")
    parser.add_argument("--max-pages", type=int, default=6, help="Maximum pages per site")
    parser.add_argument("--max-depth", type=int, default=2, help="Maximum crawl depth per site")
    parser.add_argument("--delay", type=float, default=0.5, help="Delay between requests in seconds")
    parser.add_argument("--render-js", action="store_true", help="Use Playwright to render JavaScript")
    args = parser.parse_args()

    csv_input = ensure_abs_path(os.path.join("in_progress", "files", "Test CSV.csv"))
    out_jsonl = ensure_abs_path(os.path.join("in_progress", "output", "company_info.jsonl"))
    out_csv = ensure_abs_path(os.path.join("in_progress", "output", "company_info.csv"))

    companies = read_companies_from_csv(csv_input)
    if args.limit and args.limit > 0:
        companies = companies[:args.limit]
    print(f"Found {len(companies)} companies to process (limit={args.limit})")

    os.makedirs(os.path.dirname(out_jsonl), exist_ok=True)

    results: List[Dict[str, Optional[str]]] = []

    for i, (company, url) in enumerate(companies, 1):
        print(f"\n[{i}/{len(companies)}] Processing: {company}")
        print(f"  URL: {url}")
        print(f"  Crawling website...")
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
        print(f"  Crawled {len(pages_html)} pages: {', '.join(ordered_urls[:3])}{'...' if len(ordered_urls) > 3 else ''}")
        
        if not pages_html:
            print(f"  ❌ Failed to crawl any pages")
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

        print(f"  Extracting information...")
        heur = aggregate_extractions(pages_html)
        
        print(f"  Running LLM analysis...")
        llm = llm_summarize(heur.get("page_text_sample") or "", company)
        if llm:
            print(f"  ✅ LLM analysis complete")
        else:
            print(f"  ⚠️  LLM analysis skipped (no API key or error)")
            
        results.append(normalize_result(company, url, heur, llm, ordered_urls))
        print(f"  ✅ Completed: {company}")

    print(f"\n📝 Writing results...")
    # Write JSONL
    with open(out_jsonl, "w", encoding="utf-8") as jf:
        for rec in results:
            jf.write(json.dumps(rec, ensure_ascii=False) + "\n")

    # Write CSV
    with open(out_csv, "w", newline="", encoding="utf-8") as cf:
        writer = csv.writer(cf)
        writer.writerow(["company", "url", "products", "parent_company", "management", "sources", "pages_crawled"])
        for rec in results:
            writer.writerow([
                rec.get("company"),
                rec.get("url"),
                rec.get("products"),
                rec.get("parent_company"),
                rec.get("management"),
                rec.get("sources"),
                rec.get("pages_crawled"),
            ])
    
    print(f"✅ All done! Results saved to:")
    print(f"  - {out_jsonl}")
    print(f"  - {out_csv}")


if __name__ == "__main__":
    main()


