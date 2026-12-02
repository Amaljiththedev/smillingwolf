import assert from "node:assert/strict";
import { test } from "node:test";
import { normaliseSitesDomain, siteAddress, siteFromHost } from "../lib/site-address.ts";

const domain = "consultation.smilingwolf.co.uk";

test("the sites domain setting is cleaned and checked", () => {
  assert.equal(normaliseSitesDomain(" https://Consultation.SmilingWolf.co.uk/ "), domain);
  assert.equal(normaliseSitesDomain("localhost:3000"), "localhost:3000");
  for (const bad of ["", undefined, "not a host", "a..b", "x.com:abc", "-bad.com", "x.com/path"]) {
    assert.equal(normaliseSitesDomain(bad), null, String(bad));
  }
});

test("a site's subdomain finds the site", () => {
  assert.equal(siteFromHost(`millbrook-yards.${domain}`, domain), "millbrook-yards");
  assert.equal(siteFromHost(`Millbrook-Yards.${domain.toUpperCase()}:443`, domain), "millbrook-yards");
  assert.equal(siteFromHost("market-hill.localhost:3000", "localhost:3000"), "market-hill");
});

test("anything else is not a site", () => {
  for (const host of [domain, `www.${domain}`, `admin.${domain}`, `a.b.${domain}`, `evil${domain}`, `millbrook.evil.com`, `x.${domain}`, "", "localhost:3000"]) {
    assert.equal(siteFromHost(host, domain), null, host);
  }
  assert.equal(siteFromHost(`millbrook.${domain}`, null), null);
});

test("addresses use the subdomain when it is set, the path otherwise", () => {
  assert.deepEqual(siteAddress("millbrook", { sitesDomain: domain, base: "https://app.example" }), {
    url: `https://millbrook.${domain}`,
    display: `millbrook.${domain}`,
  });
  assert.deepEqual(siteAddress("millbrook", { sitesDomain: "localhost:3000", base: "" }), { url: "http://millbrook.localhost:3000", display: "millbrook.localhost:3000" });
  assert.deepEqual(siteAddress("millbrook", { sitesDomain: null, base: "https://www.example.com/" }), { url: "https://www.example.com/millbrook", display: "www.example.com/millbrook" });
});
