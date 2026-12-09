import { createMiddleware } from "@tanstack/react-start";
import { authMiddleware } from "./middleware";

/**
 * authMiddleware plus the paywall. Use it on every server function that reads or writes boat data
 * or runs an app feature. A paid plan without a paid, current Stripe subscription is rejected here,
 * on the server, whatever the browser shows.
 *
 * Leave it OFF only the account and billing functions a blocked user needs to pay, switch to Free,
 * leave a desk or delete the account: getAccount, getBill, startCheckout, changePlan, fixPayment,
 * openBillingPortal, setPlan, unlinkDesk, deleteAccount.
 */
export const paidAccessMiddleware = createMiddleware({ type: "function" })
  .middleware([authMiddleware])
  .server(async ({ next, context }) => {
    // Dynamic import keeps the .server module (and the database) out of the client bundle.
    const { assertPaidAccess } = await import("@/lib/access.server");
    await assertPaidAccess(context.userId);
    return next();
  });
