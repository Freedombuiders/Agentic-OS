import type { Feature } from '../../context.js';
import { getCommentsService, type CommentsService } from './service.js';

let svc: CommentsService | null = null;

export const commentsFeature: Feature = {
  name: 'marketing-comments',
  start(ctx) {
    svc = getCommentsService(ctx);
    svc.start();
  },
  stop() {
    svc?.stop();
    svc = null;
  },
};
