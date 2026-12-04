import type { Feature } from '../context.js';
import { getMarketingService, type MarketingService } from './service.js';

let svc: MarketingService | null = null;

export const marketingFeature: Feature = {
  name: 'marketing',
  start(ctx) {
    svc = getMarketingService(ctx);
    svc.autoSync = true;
    if (svc.hasAdsSource()) svc.start();
  },
  stop() {
    if (svc) svc.autoSync = false;
    svc?.stop();
    svc = null;
  },
};
