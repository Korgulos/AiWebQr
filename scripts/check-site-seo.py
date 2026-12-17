import argparse
import os
import sys
from html.parser import HTMLParser
from urllib.request import Request, urlopen
from urllib.robotparser import RobotFileParser
from xml.etree import ElementTree


CANONICAL_ORIGIN = "https://www.qr-gen-me.com"
ORIGIN = os.environ.get("SITE_ORIGIN", CANONICAL_ORIGIN).rstrip("/")
PAGES = ("/", "/arte-qr-gen", "/wifi-qr-code-generator")


class PageHead(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_title = False
        self.title = ""
        self.descriptions = []
        self.canonicals = []
        self.robots = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "title":
            self.in_title = True
        elif tag == "link" and "canonical" in (attrs.get("rel") or "").lower().split():
            self.canonicals.append(attrs.get("href") or "")
        elif tag == "meta":
            name = (attrs.get("name") or "").lower()
            if name == "description":
                self.descriptions.append(attrs.get("content") or "")
            elif name in ("robots", "googlebot"):
                self.robots.append(attrs.get("content") or "")

    def handle_data(self, data):
        if self.in_title:
            self.title += data

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False


def fetch(path):
    url = ORIGIN + path
    request = Request(url, headers={"User-Agent": "AiWebQr-Site-Monitor/1.0"})
    with urlopen(request, timeout=30) as response:
        if response.status != 200 or response.geturl() != url:
            raise ValueError(f"{path} returned {response.status} at {response.geturl()}")
        return response.read().decode("utf-8"), response.headers


def check_page(path):
    body, headers = fetch(path)
    if headers.get_content_type() != "text/html" or "</head>" not in body.lower():
        raise ValueError("Expected an HTML document with a head")
    head = PageHead()
    head.feed(body[:body.lower().index("</head>")])
    if not head.title.strip():
        raise ValueError("Missing page title")
    if len(head.descriptions) != 1 or not head.descriptions[0].strip():
        raise ValueError("Expected one nonempty meta description")
    if head.canonicals != [CANONICAL_ORIGIN + path]:
        raise ValueError(f"Unexpected canonical URLs {head.canonicals!r}")
    directives = head.robots + headers.get_all("X-Robots-Tag", [])
    if any({"noindex", "none"} & set(value.lower().replace(":", " ").replace(",", " ").split()) for value in directives):
        raise ValueError("Page blocks indexing via robots directives")


def check_robots():
    body, _ = fetch("/robots.txt")
    robots = RobotFileParser()
    robots.parse(body.splitlines())
    if CANONICAL_ORIGIN + "/sitemap.xml" not in (robots.site_maps() or []):
        raise ValueError("Missing canonical sitemap reference")
    for path in PAGES:
        if not robots.can_fetch("Googlebot", CANONICAL_ORIGIN + path):
            raise ValueError(f"robots.txt blocks Googlebot from {path}")


def check_sitemap():
    body, _ = fetch("/sitemap.xml")
    root = ElementTree.fromstring(body)
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    locations = {node.text for node in root.findall("s:url/s:loc", ns)}
    missing = [path for path in PAGES if CANONICAL_ORIGIN + path not in locations]
    if missing:
        raise ValueError(f"Missing canonical sitemap entries for {', '.join(missing)}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--sitemap", action="store_true", help="Check the DB-backed sitemap")
    args = parser.parse_args()
    checks = [(path, check_page, (path,)) for path in PAGES]
    checks.append(("/robots.txt", check_robots, ()))
    if args.sitemap:
        checks.append(("/sitemap.xml", check_sitemap, ()))

    print("### Search crawl checks\n")
    failed = False
    for label, check, arguments in checks:
        try:
            check(*arguments)
            print(f"- PASS {label}")
        except (OSError, ValueError, ElementTree.ParseError) as error:
            failed = True
            print(f"- FAIL {label} ({error})")
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
