import assert from "node:assert/strict";
import { test } from "node:test";
import { customDomainProblem, dnsPointsAtUs, normaliseDomain } from "../lib/custom-domains.ts";

const ours = ["consultation.smilingwolf.co.uk", "app.smilingwolf.co.uk:443"];

test("domains are tidied", () => {
  assert.equal(normaliseDomain(" HTTPS://Consult.Riverside.gov.uk/page "), "consult.riverside.gov.uk");
  assert.equal(normaliseDomain("consult.example.org."), "consult.example.org");
  assert.equal(normaliseDomain(undefined), "");
});

test("clients' own subdomains are accepted", () => {
  for (const good of ["consult.riverside.gov.uk", "haveyoursay.millbrookyards.co.uk", "a-b.example.org"]) {
    assert.equal(customDomainProblem(good, ours), null, good);
  }
});

test("bad, bare or borrowed domains are refused", () => {
  for (const bad of ["", "localhost", "riverside", "1.2.3.4", "consult.example.org:8080", "-bad.example.org", "a..b.org", "x.y.z.123", "<b>.example.org"]) {
    assert.notEqual(customDomainProblem(bad, ours), null, bad);
  }
  assert.match(customDomainProblem("riverside.gov", ours) ?? "", /subdomain/);
  assert.match(customDomainProblem("market-hill.consultation.smilingwolf.co.uk", ours) ?? "", /belongs to Openplan/);
  assert.match(customDomainProblem("app.smilingwolf.co.uk", ours) ?? "", /belongs to Openplan/);
});

test("DNS counts as connected by CNAME or by matching addresses", () => {
  const target = "sites.consultation.smilingwolf.co.uk";
  assert.deepEqual(dnsPointsAtUs(target, { cname: ["Sites.Consultation.SmilingWolf.co.uk."], addresses: [] }, []), { connected: true });
  assert.deepEqual(dnsPointsAtUs(target, { cname: [], addresses: ["203.0.113.5"] }, ["203.0.113.5", "203.0.113.6"]), { connected: true });
  assert.equal(dnsPointsAtUs(target, { cname: [], addresses: ["198.51.100.1"] }, ["203.0.113.5"]).connected, false);
  assert.match((dnsPointsAtUs(target, { cname: [], addresses: [] }, ["203.0.113.5"]) as { reason: string }).reason, /No DNS record/);
});
