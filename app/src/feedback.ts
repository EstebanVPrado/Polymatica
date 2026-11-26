/** Opens the user’s mail app, addressed to the Polymatica developers. */
export const FEEDBACK_MAILTO =
  'mailto:devs@polymatica.com?subject=Polymatica%20AI%20feedback';

export function openFeedback(event?: { preventDefault(): void }) {
  event?.preventDefault();
  window.open(FEEDBACK_MAILTO, '_blank', 'noopener,noreferrer');
}
