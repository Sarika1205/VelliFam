"""Seed a VelliFam instance with DEMO accounts and SYNTHETIC documents (fictional people, fake numbers).

Usage: python scripts/seed_demo.py [API_BASE]   (default http://localhost:8080)
"""
import json, sys, uuid, urllib.request, urllib.error

API = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080").rstrip("/")
PASSWORD = "Demo@12345"
OWNER = {"name": "Priya Raman", "email": "demo@vellifam.app", "password": PASSWORD}
MEMBER = {"name": "Arjun Raman", "email": "arjun.demo@vellifam.app", "password": PASSWORD}

# Synthetic documents (deliberate DOB mismatch between passport and PAN record to show the consistency engine)
DOCS = {
    "Priya": [
        ("passport_priya.txt", """REPUBLIC OF INDIA - PASSPORT (SYNTHETIC SAMPLE)
Name: Priya Raman
Date of Birth: 14/03/1988
Passport No: Z1234567
Date of Issue: 10/01/2018
Date of Expiry: 09/01/2027
Address: 12 Lake View Road, Chennai 600041"""),
        ("pan_record_priya.txt", """INCOME TAX DEPARTMENT - PERMANENT ACCOUNT NUMBER (SYNTHETIC SAMPLE)
Name: Priya Ramann
Date of Birth: 15/03/1988
PAN: ABCDE1234F"""),
        ("health_policy.txt", """STAR FAMILY HEALTH INSURANCE POLICY (SYNTHETIC SAMPLE)
Policy Number: HLT-2024-778812
Insured: Priya Raman
Nominee: Arjun Raman
Sum Assured: Rs. 10,00,000
Premium: Rs. 24,500
Date of Issue: 05/02/2024
Expiry Date: 04/02/2027
Insurer: Example General Insurance Ltd"""),
    ],
    "Arjun": [
        ("sale_deed_flat.txt", """SALE DEED - REGISTRATION (SYNTHETIC SAMPLE)
Property ID: CHN-ADY-PLOT-4471
Purchaser: Arjun Raman
Address: Flat 3B, 12 Lake View Road, Chennai 600041
Consideration Amount: Rs. 85,00,000
Date of Registration: 21/06/2021
Sub-Registrar Office, Adyar"""),
        ("home_loan.txt", """HOME LOAN SANCTION LETTER (SYNTHETIC SAMPLE)
Borrower: Arjun Raman
Loan Account Number: 5566778899001234
Loan Amount: Rs. 60,00,000
Bank: Example Bank Ltd
Property: Flat 3B, 12 Lake View Road, Chennai
Date of Issue: 01/06/2021"""),
        ("vehicle_rc.txt", """REGISTRATION CERTIFICATE - MOTOR VEHICLE (SYNTHETIC SAMPLE)
Owner: Arjun Raman
Vehicle Number: TN09AB1234
Date of Registration: 12/08/2019
Insurance Valid Upto: 11/01/2027"""),
    ],
    "Meera": [
        ("school_certificate.txt", """CENTRAL BOARD - SECONDARY SCHOOL CERTIFICATE (SYNTHETIC SAMPLE)
Name: Meera Raman
Date of Birth: 02/11/2012
Institution: Example Public School, Chennai
Date of Issue: 30/05/2028"""),
    ],
}


def call(method, path, token=None, body=None, raw=None, ctype="application/json"):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    req = urllib.request.Request(API + path, data=data, method=method)
    if data is not None:
        req.add_header("Content-Type", ctype)
    if token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            txt = r.read().decode()
            return json.loads(txt) if txt else None
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"{method} {path} -> {e.code}: {e.read().decode()[:300]}")


def auth(u):
    try:
        return call("POST", "/api/auth/register", body=u)
    except RuntimeError:
        return call("POST", "/api/auth/login", body={"email": u["email"], "password": u["password"]})


def upload(token, wid, fname, text, person_id):
    b = uuid.uuid4().hex
    parts = []
    def field(name, value):
        parts.append(f'--{b}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
    field("personId", person_id)
    parts.append(f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="{fname}"\r\nContent-Type: text/plain\r\n\r\n'.encode()
                 + text.encode() + b"\r\n")
    parts.append(f"--{b}--\r\n".encode())
    return call("POST", f"/api/workspaces/{wid}/documents", token, raw=b"".join(parts),
                ctype=f"multipart/form-data; boundary={b}")


def main():
    owner = auth(OWNER)
    auth(MEMBER)
    tok = owner["token"]
    wid = call("GET", "/api/workspaces", tok)[0]["id"]
    people = {p["name"].split()[0]: p for p in call("GET", f"/api/workspaces/{wid}/people", tok)}
    for name, rel, dob in [("Arjun Raman", "Spouse", "1985-07-22"), ("Meera Raman", "Daughter", "2012-11-02")]:
        if name.split()[0] not in people:
            people[name.split()[0]] = call("POST", f"/api/workspaces/{wid}/people", tok,
                                           {"name": name, "relation": rel, "dateOfBirth": dob})
    if "Priya" not in people:
        people["Priya"] = next(iter(people.values()))
    try:
        call("POST", f"/api/workspaces/{wid}/members", tok, {"email": MEMBER["email"], "role": "MEMBER"})
    except RuntimeError as e:
        print("member:", e)
    existing = {d["name"] for d in call("GET", f"/api/workspaces/{wid}/documents", tok)}
    for who, docs in DOCS.items():
        for fname, text in docs:
            if fname in existing:
                continue
            d = upload(tok, wid, fname, text, people[who]["id"])
            print(f"uploaded {fname}: {d.get('category')} ({d.get('status')}, {len(d.get('fields') or [])} fields)")
    try:
        call("POST", f"/api/workspaces/{wid}/entities", tok,
             {"type": "PROPERTY", "name": "Flat 3B, Lake View Road", "ownerPersonId": people["Arjun"]["id"]})
    except RuntimeError as e:
        print("entity:", e)
    print(f"\nDemo ready. Owner: {OWNER['email']} / {PASSWORD}   Member: {MEMBER['email']} / {PASSWORD}")


if __name__ == "__main__":
    main()
