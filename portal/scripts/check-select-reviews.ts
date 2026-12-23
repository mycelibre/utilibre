import { published, reviewStatus } from '../src/pages/select-reviews.ts';

// The scheduled job checks the published evidence. A passing run never
// renews a review or makes claims about a third-party deployment.
const now = Date.now();
for (const review of published) {
  const status = reviewStatus(review, now);
  if (status !== 'current') {
    console.error(`Select review ${status}: ${review.name} (checked ${review.checked})`);
    process.exitCode = 1;
  }
}
process.stdout.write(`Checked ${published.length} Select review records.\n`);
