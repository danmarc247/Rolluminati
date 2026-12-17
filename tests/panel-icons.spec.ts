import { expect, test } from '@playwright/test'

test('outgoing item and mode dialogs never mount an unbounded icon, including X dismissal', async ({page}) => {
  await page.setViewportSize({width:393,height:657})
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.addInitScript(() => {
    const attach = Element.prototype.attachShadow
    Element.prototype.attachShadow = function(options) {
      const root = attach.call(this, options)
      if (this.hasAttribute('data-panel-curtain')) {
        new MutationObserver(() => {
          const icons = Array.from(root.querySelectorAll('svg'))
          const widths = icons.flatMap(i=>[Number(i.getAttribute('width')),Number(i.getAttribute('height'))])
          const sizes = icons.flatMap(i=>[i.getBoundingClientRect().width,i.getBoundingClientRect().height])
          const expected = root.querySelector('.modes') ? 1 : 0
          const valid = icons.length === expected && [...widths,...sizes].every(w=>w>0 && w<48)
          document.documentElement.dataset.lastExit = valid ? 'fit' : JSON.stringify({expected,widths,sizes})
        }).observe(root,{childList:true,subtree:true})
      }
      return root
    }
  })
  await page.goto('/')
  const press = async (id:string) => page.locator('#'+id).click()
  await press('solo')
  await expect(page.locator('#mode')).toHaveText('Campaign')
  for (const [button,exit] of [['mode','close'],['mode','exhibition'],['edit-items','close'],['edit-items','save']]) {
    await press(button)
    await expect(page.locator('#panel')).toBeVisible()
    await page.evaluate(()=>delete document.documentElement.dataset.lastExit)
    await press(exit)
    await expect(page.locator('html')).toHaveAttribute('data-last-exit','fit')
    await expect(page.locator('#panel')).toBeHidden()
    await expect(page.locator('[data-panel-curtain]')).toHaveCount(0)
  }
})
