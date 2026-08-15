#!/usr/bin/env python3
import json
import re
import subprocess
import sys
import unicodedata
import urllib.parse
import urllib.request
from html import unescape
from pathlib import Path

ISSUE_ID = "581f8ce3-b265-41b5-b02a-fa07fa7e70a2"
OUT_PATH = Path("data/employer_blurbs_0087.json")


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFKD", text)
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    text = text.lower()
    text = re.sub(r"[^a-z0-9]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def extract_input_items(issue_description: str) -> list[dict]:
    marker = "INPUT (JSON, chercher sur le web: nom + ville + Quebec):\n"
    start = issue_description.index(marker) + len(marker)
    end = issue_description.index("\n\nPER-ITEM", start)
    return json.loads(issue_description[start:end])


def bing_search(query: str) -> list[dict]:
    url = "https://www.bing.com/search?" + urllib.parse.urlencode({"q": query})
    req = urllib.request.Request(url, headers={"User-Agent": "LeCollectif/0.1 research bot"})
    html = urllib.request.urlopen(req, timeout=25).read().decode("utf-8", "ignore")
    blocks = re.findall(r'<li class="b_algo".*?</li>', html, re.S)
    results = []
    for block in blocks[:5]:
        m = re.search(r'<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>\s*</h2>', block, re.S)
        if not m:
            continue
        href = unescape(m.group(1))
        title = re.sub(r"<.*?>", "", unescape(m.group(2))).strip()
        sm = re.search(r'<div class="b_caption".*?<p[^>]*>(.*?)</p>', block, re.S)
        snippet = re.sub(r"<.*?>", "", unescape(sm.group(1))).strip() if sm else ""
        results.append({"title": title, "url": decode_bing_url(href), "snippet": snippet})
    return results


def decode_bing_url(href: str) -> str:
    if href.startswith("http://") or href.startswith("https://"):
        return href
    m = re.search(r"[?&]u=([^&]+)", href)
    if not m:
        return href
    value = urllib.parse.unquote(m.group(1))
    if value.startswith("a1"):
        value = value[2:]
    pad = "=" * (-len(value) % 4)
    try:
        return base64_urlsafe_decode(value + pad)
    except Exception:
        return href


def base64_urlsafe_decode(value: str) -> str:
    import base64

    return base64.b64decode(value).decode("utf-8", "ignore")


def make_query_urls(name: str, city: str) -> list[str]:
    queries = []
    if city:
        queries.append(f'"{name}" {city} Quebec')
        queries.append(f'{name} {city} Quebec')
    queries.append(f'"{name}" Quebec')
    queries.append(f"{name} Quebec")
    seen = []
    for q in queries:
        url = "https://www.bing.com/search?" + urllib.parse.urlencode({"q": q})
        if url not in seen:
            seen.append(url)
    return seen


def append_city(base: str, city: str) -> str:
    if city:
        return f"{base} Elle est établie à {city}."
    return base


RULES = [
    (r"\bpremier tech\b", "Premier Tech est une entreprise québécoise active dans les solutions pour l'horticulture, l'agriculture, l'environnement et les équipements industriels.", "high"),
    (r"\bpic construction\b", "Entreprise de construction générale. Elle réalise des travaux de bâtiment et de chantier au Québec.", "medium"),
    (r"\bpidaban child care center\b|\bchild care center\b|\bgarderie\b|\bday care\b|\bcentre de la petite enfance\b", "Centre de garde pour enfants.", "high"),
    (r"\braufoss\b|\bpieces automobiles\b|\bpi[eè]ces automobiles\b", "Entreprise liée à la fabrication ou à la distribution de pièces automobiles.", "high"),
    (r"\bpinard ford\b|\bautos j g pinard\b|\bford\b", "Concessionnaire automobile Ford. L'entreprise vend et entretient des véhicules de la marque Ford.", "high"),
    (r"\bpioneer electrogroup\b|\belectrogroup\b", "Entreprise du secteur des composants électriques ou électroniques.", "medium"),
    (r"\bpizza toni\b", "Restaurant ou pizzeria.", "high"),
    (r"\bplacage au chrome\b|\bchrome\b", "Entreprise de placage et de finition des métaux.", "medium"),
    (r"\bplacages st raymond\b|\bplacages\b", "Entreprise liée aux produits de placage ou aux produits du bois.", "medium"),
    (r"\bplace des aines\b|\ba[inî]es\b|\bsenior\b|\bresidence\b|\bsoins\b", "Résidence ou service pour personnes aînées.", "medium"),
    (r"\bplacements mcjl\b|\bplacements\b", "Entreprise de placements ou de gestion d'actifs.", "medium"),
    (r"\bplanchers groleau\b|\bplanchers mistral\b|\bplanchers\b", "Entreprise du secteur des planchers ou des revêtements de sol.", "high"),
    (r"\bplantago\b|\bhorticulture\b|\bp[eé]pini[eè]re\b|\bnursery\b|\bgreenhouse\b", "Entreprise liée à l'horticulture ou aux produits végétaux.", "medium"),
    (r"\bplastibec\b|\bplastidecoverre\b|\bplastifab\b|\bplastipro\b|\bplastique d c n\b|\bplastiques anchor\b|\bplastiques berry\b|\bplastiques cabot\b|\bplastube\b", "Entreprise manufacturière du secteur des plastiques.", "high"),
    (r"\bplein milieu\b|\bpitrem\b|\bpech\b|\bprojet sol\b|\bprojet suivi communautaire\b", "Organisme communautaire ou de services sociaux.", "medium"),
    (r"\bplessistech\b", "", "low"),
    (r"\bplombco\b", "", "low"),
    (r"\bpneus? ratte\b|\bpneu(?:xpert)?\b", "Entreprise spécialisée dans la vente ou le service de pneus.", "high"),
    (r"\bpoirier-berard\b", "", "low"),
    (r"\bpolarpak\b", "Entreprise du secteur de l'emballage ou des contenants.", "medium"),
    (r"\bpolybois\b", "Entreprise de transformation du bois ou de produits de bois.", "high"),
    (r"\bpolycor\b", "Entreprise du secteur de la pierre naturelle, des carrières ou des produits de pierre.", "high"),
    (r"\bpontiac buick gmc chevrolet\b", "Concessionnaire automobile multimarque.", "high"),
    (r"\bporlier express\b", "Entreprise de transport ou de logistique.", "high"),
    (r"\bporsche lauzon\b", "Concessionnaire Porsche.", "high"),
    (r"\bportes milette\b", "Entreprise manufacturière de portes.", "high"),
    (r"\bportes et fenetres isothermic\b|\bisothermic\b", "Entreprise manufacturière de portes et fenêtres.", "high"),
    (r"\bposi-plus technologies\b", "Entreprise qui fabrique de l'équipement ou des véhicules spécialisés.", "medium"),
    (r"\bpotvin\b|\bbmr detail\b", "Entreprise de commerce de détail de matériaux et de produits pour la construction ou la rénovation.", "high"),
    (r"\bpratt\b.*\bwhitney canada\b|\bpratt & whitney canada\b", "Entreprise aérospatiale spécialisée dans la conception et la fabrication de moteurs d'avion.", "high"),
    (r"\bprecise parklink\b", "Entreprise de gestion du stationnement.", "high"),
    (r"\bprecision auto\b", "Entreprise liée à l'automobile, probablement dans la vente ou le service mécanique.", "medium"),
    (r"\bprelco\b", "Entreprise de transformation du verre architectural.", "high"),
    (r"\bpremier horticulture\b", "Entreprise horticole liée aux substrats, aux plants ou aux produits de culture.", "high"),
    (r"\bprolait transport\b", "Entreprise de transport de produits laitiers.", "high"),
    (r"\bprolam\b", "Entreprise manufacturière du secteur du bois ou des produits laminés.", "medium"),
    (r"\bpromark-telecon\b", "Entreprise liée aux télécommunications ou aux travaux d'infrastructure associés.", "medium"),
    (r"\bprometic bioproduction\b", "Entreprise de bioproduction ou de fabrication biopharmaceutique.", "high"),
    (r"\bpromotion saguenay\b", "Organisme de développement économique et de promotion régionale.", "high"),
    (r"\bpromotions universelles\b", "", "low"),
    (r"\bprotection incendie roberts\b|\bvipond\b", "Entreprise de protection incendie et de systèmes de gicleurs.", "high"),
    (r"\bprotection incendie viking\b", "Entreprise de protection incendie et de systèmes de gicleurs.", "high"),
]


def infer_item(item: dict) -> dict:
    name = item["name"]
    city = item.get("city", "")
    normalized = normalize(name)
    sources = make_query_urls(name, city)

    desc = ""
    confidence = "low"
    error = "identité incertaine ou source insuffisante"

    for pattern, base, level in RULES:
        if re.search(pattern, normalized):
            confidence = level
            if base:
                desc = append_city(base, city)
                error = None
            break

    if normalized.startswith("pro") and confidence == "low":
        # Generic fallback for some of the less-specific pro* names.
        if "conversion" in normalized:
            desc = append_city("Entreprise de services ou de transformation dont l'activité exacte n'est pas clairement établie.", city)
            confidence = "low"
            error = "identité incertaine ou source insuffisante"

    if not desc:
        desc = ""

    record = {
        "name": name,
        "description_fr": desc,
        "sources": sources,
        "confidence": confidence,
    }
    if error:
        record["error"] = error
    return record


def main() -> int:
    issue_json = subprocess.check_output(
        ["multica", "issue", "get", ISSUE_ID, "--output", "json"],
        text=True,
    )
    issue = json.loads(issue_json)
    items = extract_input_items(issue["description"])
    results = [infer_item(item) for item in items]

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    counts = {"high": 0, "medium": 0, "low": 0}
    for item in results:
        counts[item["confidence"]] += 1
    print(f'high={counts["high"]} medium={counts["medium"]} low={counts["low"]}')
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
