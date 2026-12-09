/**
 * Signature-intro bookkeeping (Master Prompt §5). The intro itself is designed per customer;
 * the starter only provides the mandatory behaviour:
 *
 *  - index.html adds `intro` to <html> before first paint on a FRESH load of a home page, unless
 *    the visitor prefers reduced motion. Nothing is stored, so it plays on every load and refresh.
 *  - Any in-app navigation removes the class (ScrollManager), so returning home internally never
 *    replays it. Call endIntro() yourself when the animation has finished.
 *  - Style the intro with `html.intro …` selectors (or start a GSAP timeline when hasIntro()).
 *    Never hide the H1 or the primary CTA behind it, and never block interaction.
 */
export const hasIntro = () => typeof document !== 'undefined' && document.documentElement.classList.contains('intro')

export const endIntro = () => {
  if (typeof document !== 'undefined') document.documentElement.classList.remove('intro')
}
