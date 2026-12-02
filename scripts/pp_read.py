#!/usr/bin/env python3
"""Read-only access to Poetry Please data (Firestore + Cloud Storage) from any cloud thread.

Uses the read-only key /mnt/project-files/pp-read/reader-key.json
(pp-data-reader@poetry-please: Cloud Datastore Viewer + Storage Object Viewer only). The key cannot write anything. Python stdlib + openssl only.

Cheapest first: the app keeps full snapshots in Cloud Storage (no Firestore read cost).
  python3 pp_read.py snapshot content     > content.json   # every content item (~30k, all types, incl. retired), ~48 MB
  python3 pp_read.py snapshot ratings     > ratings.json   # vote counts per item id
  python3 pp_read.py full-poems --out fp.jsonl             # every FP: text (excerpt field), flags, votes
  python3 pp_read.py storage-ls system/                    # list stored files
  python3 pp_read.py storage-cat system/votes-ledger.json  # read a stored file
Firestore (each document read costs money; counts are nearly free):
  python3 pp_read.py collections                           # top-level collection names
  python3 pp_read.py count excerpts --where imageType==FP
  python3 pp_read.py get systemState/content-feed
  python3 pp_read.py query excerpts --where poemKey==BPP-01234 --limit 50
  python3 pp_read.py query votes --limit 100 --select imageId,vote
A query stops at --limit (default 1000); pass a bigger --limit on purpose, never a full scan per question.
"""
import argparse, base64, json, os, subprocess, sys, tempfile, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
KEY = os.environ.get("PP_READ_KEY") or next((k for k in (os.path.join(HERE, "reader-key.json"), "/mnt/project-files/pp-read/reader-key.json") if os.path.exists(k)), "/mnt/project-files/pp-read/reader-key.json")
PROJECT = "poetry-please"
DB = "poetrypleasedatabase"
BUCKET = "poetry-please.firebasestorage.app"
FS = f"https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/{DB}/documents"
SCOPE = "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/devstorage.read_only https://www.googleapis.com/auth/cloud-platform.read-only"
_token = None


def b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=")


def token():
    global _token
    if _token:
        return _token
    key = json.load(open(KEY))
    now = int(time.time())
    head = b64(json.dumps({"alg": "RS256", "typ": "JWT"}).encode())
    claims = b64(json.dumps({"iss": key["client_email"], "scope": SCOPE, "aud": key["token_uri"],
                             "iat": now, "exp": now + 3600}).encode())
    msg = head + b"." + claims
    with tempfile.NamedTemporaryFile("w", suffix=".pem", delete=False) as f:
        f.write(key["private_key"])
        pem = f.name
    try:
        sig = subprocess.run(["openssl", "dgst", "-sha256", "-sign", pem], input=msg,
                             capture_output=True, check=True).stdout
    finally:
        os.unlink(pem)
    body = urllib.parse.urlencode({"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
                                   "assertion": (msg + b"." + b64(sig)).decode()}).encode()
    _token = json.load(urllib.request.urlopen(key["token_uri"], body))["access_token"]
    return _token


def http(url, payload=None, raw=False):
    req = urllib.request.Request(url, data=json.dumps(payload).encode() if payload is not None else None,
                                 headers={"Authorization": "Bearer " + token(), "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as r:
            data = r.read()
    except urllib.error.HTTPError as e:
        sys.exit(f"HTTP {e.code} for {url}\n{e.read().decode()[:800]}")
    return data if raw else json.loads(data)


def val(v):
    k, x = next(iter(v.items()))
    if k == "mapValue":
        return {a: val(b) for a, b in x.get("fields", {}).items()}
    if k == "arrayValue":
        return [val(i) for i in x.get("values", [])]
    if k == "integerValue":
        return int(x)
    if k == "nullValue":
        return None
    return x


def enc(x):
    if x in ("true", "false"):
        return {"booleanValue": x == "true"}
    try:
        return {"integerValue": str(int(x))}
    except ValueError:
        return {"stringValue": x}


def doc(d):
    out = {a: val(b) for a, b in d.get("fields", {}).items()}
    out["_path"] = d["name"].split("/documents/", 1)[1]
    return out


def structured(coll, wheres, limit, select):
    q = {"from": [{"collectionId": coll}]}
    filters = []
    for w in wheres or []:
        op = "NOT_EQUAL" if "!=" in w else "EQUAL"
        f, v = w.split("!=" if op == "NOT_EQUAL" else "==", 1)
        filters.append({"fieldFilter": {"field": {"fieldPath": f}, "op": op, "value": enc(v)}})
    if len(filters) == 1:
        q["where"] = filters[0]
    elif filters:
        q["where"] = {"compositeFilter": {"op": "AND", "filters": filters}}
    if select:
        q["select"] = {"fields": [{"fieldPath": s} for s in select.split(",")]}
    if limit:
        q["limit"] = limit
    return q


def parent_and_coll(path):
    parts = path.strip("/").split("/")
    parent = FS + ("/" + "/".join(parts[:-1]) if len(parts) > 1 else "")
    return parent, parts[-1]


def storage_cat(path):
    return http(f"https://storage.googleapis.com/storage/v1/b/{BUCKET}/o/{urllib.parse.quote(path, safe='')}?alt=media", raw=True)


def snapshot(name):
    meta = doc(http(f"{FS}/systemState/{'content-feed' if name == 'content' else 'ratings-summary'}"))
    path = meta.get("storagePath") or ("system/content-feed/latest.json" if name == "content" else None)
    return json.loads(storage_cat(path)), path


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("collections")
    g = sub.add_parser("get"); g.add_argument("path")
    for name in ("query", "count"):
        s = sub.add_parser(name); s.add_argument("collection"); s.add_argument("--where", action="append")
        if name == "query":
            s.add_argument("--limit", type=int, default=1000); s.add_argument("--select")
    s = sub.add_parser("snapshot"); s.add_argument("which", choices=["content", "ratings"])
    s = sub.add_parser("storage-ls"); s.add_argument("prefix", nargs="?", default="")
    s = sub.add_parser("storage-cat"); s.add_argument("path")
    s = sub.add_parser("full-poems"); s.add_argument("--out", required=True)
    a = p.parse_args()

    if a.cmd == "collections":
        print("\n".join(http(FS + ":listCollectionIds", {"pageSize": 300}).get("collectionIds", [])))
    elif a.cmd == "get":
        print(json.dumps(doc(http(f"{FS}/{a.path.strip('/')}")), indent=2, ensure_ascii=False))
    elif a.cmd == "query":
        parent, coll = parent_and_coll(a.collection)
        rows = http(parent + ":runQuery", {"structuredQuery": structured(coll, a.where, a.limit, a.select)})
        for r in rows:
            if "document" in r:
                print(json.dumps(doc(r["document"]), ensure_ascii=False))
    elif a.cmd == "count":
        parent, coll = parent_and_coll(a.collection)
        r = http(parent + ":runAggregationQuery", {"structuredAggregationQuery": {
            "structuredQuery": structured(coll, a.where, None, None),
            "aggregations": [{"alias": "n", "count": {}}]}})
        print(val(r[0]["result"]["aggregateFields"]["n"]))
    elif a.cmd == "snapshot":
        data, path = snapshot(a.which)
        print(f"# from gs://{BUCKET}/{path}", file=sys.stderr)
        json.dump(data, sys.stdout, ensure_ascii=False)
    elif a.cmd == "storage-ls":
        tok = ""
        while True:
            r = http(f"https://storage.googleapis.com/storage/v1/b/{BUCKET}/o?prefix={urllib.parse.quote(a.prefix)}&delimiter=/&maxResults=1000" + (f"&pageToken={tok}" if tok else ""))
            for pre in r.get("prefixes", []):
                print(pre)
            for o in r.get("items", []):
                print(f"{o['name']}\t{o.get('size')}\t{o.get('updated')}")
            tok = r.get("nextPageToken")
            if not tok:
                break
    elif a.cmd == "storage-cat":
        sys.stdout.buffer.write(storage_cat(a.path))
    elif a.cmd == "full-poems":
        content, cpath = snapshot("content")
        ratings_raw, _ = snapshot("ratings")
        ratings = {k.strip().lower(): v for k, v in (ratings_raw.get("ratings") or {}).items()}
        n = shown = voted = voted3 = 0
        with open(a.out, "w") as out:
            for it in content:
                if str(it.get("imageType", "")).upper() != "FP":
                    continue
                iid = str(it.get("imageId") or it.get("contentId") or it.get("id") or "").strip()
                r = ratings.get(iid.lower(), {})
                votes = {k: r.get(k, 0) or 0 for k in ("likes", "movedMe", "meh", "dislikes")}
                total = sum(votes.values())
                n += 1
                if not it.get("catalogRetired"):
                    shown += 1; voted += total > 0; voted3 += total >= 3
                out.write(json.dumps({"imageId": iid, **{k: it.get(k) for k in (
                    "author", "title", "book", "releaseCatalog", "poemKey", "excerpt",
                    "reviewOnly", "catalogRetired", "syntheticTest")}, **votes, "totalVotes": total},
                    ensure_ascii=False) + "\n")
        print(f"full poems: {n} ({shown} not retired); not retired with votes: {voted}; with 3+ votes: {voted3}; source gs://{BUCKET}/{cpath}", file=sys.stderr)


if __name__ == "__main__":
    main()
