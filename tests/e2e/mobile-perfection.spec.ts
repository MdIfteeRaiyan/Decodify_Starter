import { test, expect, type Page } from '@playwright/test';

/**
 * Mobile perfection (2027-01-03, pre-Capacitor): touch players must
 * never read keyboard prompts (Press E/Z/Space, keys 1-8…) on any
 * surface, and the stage must fill the viewport in portrait and
 * landscape. Visible text only — CSS-hidden keyboard help is excluded
 * by innerText, exactly as a player would (not) see it.
 */

const KEYBOARD_TEXT =
  /press (e|q|z|t|j|space)\b|space to continue|keys? 1|keyboard|E চাপ|Q চাপ|স্পেস চাপ|কীবোর্ড/i;

async function expectNoKeyboardText(page: Page) {
  const text = await page.evaluate(() => document.body.innerText);
  expect(text).not.toMatch(KEYBOARD_TEXT);
}

async function expectStageFills(page: Page) {
  const m = await page.evaluate(() => {
    const stage = document.querySelector('canvas')?.getBoundingClientRect();
    return {
      w: innerWidth,
      h: innerHeight,
      cw: stage?.width ?? 0,
      ch: stage?.height ?? 0,
      scrollW: document.documentElement.scrollWidth - innerWidth,
      hint: document.documentElement.dataset.hintMode,
    };
  });
  expect(m.hint).toBe('touch');
  expect(m.scrollW).toBe(0);
  // Portrait: stage spans full width, deck below. Landscape: stage
  // spans full height, thumb clusters in the side pillars (Genshin
  // pattern) — never a small letterboxed island either way.
  if (m.h > m.w) {
    expect(m.cw).toBeGreaterThanOrEqual(m.w - 2);
    expect(m.ch).toBeGreaterThanOrEqual((m.w * 9) / 16 - 2);
  } else {
    expect(m.ch).toBeGreaterThanOrEqual(m.h - 2);
    expect(m.cw).toBeGreaterThanOrEqual(Math.min(m.w, (m.h * 16) / 9) - 2);
  }
}

for (const [name, viewport] of [
  ['portrait', { width: 390, height: 844 }],
  ['landscape', { width: 915, height: 412 }],
] as const) {
  for (const lang of ['en', 'bn'] as const) {
    test(`touch ${name} ${lang}: no keyboard prompts, stage fills`, async ({
      browser,
    }) => {
      const ctx = await browser.newContext({
        viewport,
        hasTouch: true,
        isMobile: true,
      });
      const page = await ctx.newPage();
      await page.goto('/?renderer=canvas&lang=' + lang);
      await page.waitForTimeout(1500);
      await expectNoKeyboardText(page);
      await expectStageFills(page);
      // Settings surface
      const settings = page.getByRole('button', {
        name: lang === 'bn' ? /সেটিংস/ : /Settings/,
      });
      if (await settings.count()) {
        await settings.first().tap();
        await page.waitForTimeout(600);
        await expectNoKeyboardText(page);
        await page.keyboard.press('Escape').catch(() => {});
        await page.waitForTimeout(400);
      }
      // Chapter 1 gameplay surface
      const newGame = page.getByRole('button', {
        name: lang === 'bn' ? 'নতুন যাত্রা' : 'New Game',
        exact: true,
      });
      if (await newGame.count()) {
        await newGame.tap();
        await page.waitForTimeout(800);
        await expectNoKeyboardText(page);
        const play = page.getByRole('button', {
          name: lang === 'bn' ? /খেলো|শুরু/ : /Play Chapter 1/,
        });
        if (await play.count()) {
          await play.first().tap();
          await page.waitForTimeout(2500);
          await expectNoKeyboardText(page);
          await expectStageFills(page);
        }
      }
      await ctx.close();
    });
  }
}
