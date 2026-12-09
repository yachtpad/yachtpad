import assert from "node:assert/strict";
import test from "node:test";
import { BUILT_IN_EXEMPT_EMAILS, isExemptEmail, isPaymentRequiredError, paymentRequiredMessage, subscriptionBlock } from "./access.ts";

const now = Date.UTC(2026, 11, 9);
const at = (status: string) => ({ status, lastEventAt: now / 1000 });

test("only active and trialing unlock a paid plan", () => {
  assert.equal(subscriptionBlock(at("active"), now), null);
  assert.equal(subscriptionBlock(at("trialing"), now), null);
});

test("every other Stripe status is blocked", () => {
  for (const status of ["incomplete", "incomplete_expired", "past_due", "unpaid", "canceled", "paused"]) {
    assert.equal(subscriptionBlock(at(status), now), status);
  }
  assert.equal(subscriptionBlock(at("something_new"), now), "inactive");
});

test("no subscription on record is blocked", () => {
  assert.equal(subscriptionBlock(null, now), "no_subscription");
});

test("the payment-required error is recognised", () => {
  assert.equal(isPaymentRequiredError(new Error(paymentRequiredMessage())), true);
  assert.equal(isPaymentRequiredError(new Error("Unauthorized")), false);
});

test("the built-in exempt list is exactly Tim's three emails", () => {
  assert.deepEqual([...BUILT_IN_EXEMPT_EMAILS].sort(), ["test@getyachtpad.com", "tim@foxyachtsales.com", "tsmallwoodporta@yahoo.com"]);
});

test("each exempt email passes with no subscription, in any casing and with spaces", () => {
  for (const email of ["tsmallwoodporta@yahoo.com", "tim@foxyachtsales.com", "test@getyachtpad.com"]) {
    for (const variant of [email, email.toUpperCase(), `  ${email}  `, email.replace(/^./, (c) => c.toUpperCase())]) {
      assert.equal(isExemptEmail(variant, undefined), true, variant);
    }
  }
});

test("a random paid email is not exempt, so with no subscription it still locks", () => {
  assert.equal(isExemptEmail("customer@example.com", undefined), false);
  assert.equal(subscriptionBlock(null, now), "no_subscription");
  // Look-alike addresses are not exempt.
  assert.equal(isExemptEmail("tim@foxyachtsales.com.evil.test", undefined), false);
  assert.equal(isExemptEmail("tim+x@foxyachtsales.com", undefined), false);
  assert.equal(isExemptEmail("", undefined), false);
  assert.equal(isExemptEmail(null, undefined), false);
});

test("PAYWALL_EXEMPT_EMAILS adds emails on top of the built-in list", () => {
  const env = " Comped@Example.com ,, other@example.org";
  assert.equal(isExemptEmail("comped@example.com", env), true);
  assert.equal(isExemptEmail("OTHER@example.org", env), true);
  assert.equal(isExemptEmail("tim@foxyachtsales.com", env), true);
  assert.equal(isExemptEmail("customer@example.com", env), false);
});
