/** EchoStream SaaS plans — limits, features, and public pricing copy. */

export const PLAN_IDS = ['free', 'growth', 'pro'];
export const TRIAL_DAYS = 30;

export const PLAN_CATALOG = {
  free: {
    id: 'free',
    name: 'Free',
    priceMonthly: 0,
    maxStores: 1,
    maxTeamSeats: 2,
    maxCampaignsPerMonth: 2,
    blurb: 'Launch one workspace and prove the embed.',
    features: {
      campaigns: true,
      thankYouEmails: false,
      googleReviews: true,
      designLab: true,
      aiCampaignDraft: false,
      verifiedBuyerHmac: true,
      prioritySupport: false,
    },
    highlights: ['1 store / site', '2 team seats', '2 campaigns / month', 'Design Lab + widgets', 'Google Reviews sync'],
  },
  growth: {
    id: 'growth',
    name: 'Growth',
    priceMonthly: 29,
    maxStores: 5,
    maxTeamSeats: 10,
    maxCampaignsPerMonth: 20,
    blurb: 'Multi-store teams, campaigns, and thank-you emails.',
    features: {
      campaigns: true,
      thankYouEmails: true,
      googleReviews: true,
      designLab: true,
      aiCampaignDraft: true,
      verifiedBuyerHmac: true,
      prioritySupport: false,
    },
    highlights: ['5 stores', '10 team seats', '20 campaigns / month', 'Thank-you emails', 'AI campaign draft'],
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    priceMonthly: 79,
    maxStores: -1,
    maxTeamSeats: -1,
    maxCampaignsPerMonth: -1,
    blurb: 'Unlimited workspaces for scaling brands.',
    features: {
      campaigns: true,
      thankYouEmails: true,
      googleReviews: true,
      designLab: true,
      aiCampaignDraft: true,
      verifiedBuyerHmac: true,
      prioritySupport: true,
    },
    highlights: ['Unlimited stores', 'Unlimited seats', 'Unlimited campaigns', 'Everything in Growth', 'Priority support path'],
  },
};

export function resolvePlanId(plan) {
  const id = String(plan || 'free').toLowerCase();
  return PLAN_CATALOG[id] ? id : 'free';
}

export function getPlanLimits(plan) {
  return PLAN_CATALOG[resolvePlanId(plan)];
}

/** -1 means unlimited */
export function isWithinLimit(used, max) {
  if (max < 0) return true;
  return used < max;
}

export function computeTrialEndsAt(from = new Date()) {
  const d = new Date(from);
  d.setDate(d.getDate() + TRIAL_DAYS);
  return d;
}

/**
 * Displayed plan and status. A paid plan with a live period or a saved card
 * is not shown as free. A paid plan with no live subscription is shown as free.
 */
export function deriveBillingView(userLike = {}) {
  const storedPlan = resolvePlanId(userLike.plan);
  let status = String(userLike.subscriptionStatus || 'none').toLowerCase();
  if (status === 'free') status = 'none';
  const periodEnd = userLike.currentPeriodEnd ? new Date(userLike.currentPeriodEnd) : null;
  const periodLive = periodEnd && !Number.isNaN(periodEnd.getTime()) && periodEnd.getTime() > Date.now();
  const hasProvider = Boolean(
    userLike.lemonSqueezySubscriptionId || userLike.stripeSubscriptionId || userLike.paymentMethodLast4
  );

  if (storedPlan !== 'free' && (status === 'none' || status === '') && (periodLive || hasProvider)) {
    status = 'active';
  }

  const liveStatus = status === 'active' || status === 'past_due' || status === 'trialing';
  let planId = storedPlan;
  if (!liveStatus && !periodLive && !userLike.cancelAtPeriodEnd) {
    planId = 'free';
  } else if (liveStatus && storedPlan === 'free') {
    planId = 'growth';
  }
  return { planId, subscriptionStatus: status };
}

/**
 * Effective entitlements — derived from the stored plan and Lemon subscription fields.
 */
export function getEffectivePlanId(userLike = {}) {
  return deriveBillingView(userLike).planId;
}

export function getEntitlements(userLike = {}) {
  const view = deriveBillingView(userLike);
  const catalog = getPlanLimits(view.planId);

  return {
    planId: view.planId,
    catalog,
    onTrial: view.subscriptionStatus === 'trialing',
    trialEndsAt: userLike.trialEndsAt || null,
    subscriptionStatus: view.subscriptionStatus,
    currentPeriodEnd: userLike.currentPeriodEnd || null,
    cancelAtPeriodEnd: Boolean(userLike.cancelAtPeriodEnd),
    features: catalog.features,
  };
}

export function assertFeature(userLike, featureKey) {
  const ent = getEntitlements(userLike);
  return Boolean(ent.features?.[featureKey]);
}
