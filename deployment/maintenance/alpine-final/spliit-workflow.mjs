// SPDX-FileCopyrightText: 2026 Mycelibre contributors
// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict';

export async function exerciseExpenses(browser, origin) {
 assert(['http://127.0.0.1:3434', 'http://127.0.0.1:3000'].includes(origin));
 const context=await browser.newContext({locale:'en-US',serviceWorkers:'block'}),page=await context.newPage(),outside=new Set();
 context.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==origin)outside.add(new URL(r.url()).origin);});
 page.setDefaultTimeout(20000);await page.goto(origin+'/groups/create');
 await page.locator('input[name="name"]').fill('Fictional maintenance group');await page.waitForTimeout(250);
 for(const [i,name] of ['Ana Example','Bruno Example','Clara Example'].entries())await page.locator(`input[name="participants.${i}.name"]`).fill(name);
 await page.getByRole('button',{name:'Create',exact:true}).click();await page.waitForURL(/\/groups\/[^/]+\/expenses$/);
 const id=new URL(page.url()).pathname.split('/')[2];await page.goto(`${origin}/groups/${id}/expenses/create`);
 await page.locator('input[name="title"]').fill('Fictional notebooks');await page.locator('input[name="amount"]').fill('60');
 await page.getByTestId('paid-by').click();await page.getByRole('option',{name:'Ana Example',exact:true}).click();await page.getByRole('button',{name:'Create',exact:true}).click();await page.waitForURL(/\/groups\/[^/]+\/expenses$/);
 await page.getByTestId('expense-card').filter({hasText:'Fictional notebooks'}).waitFor();
 const data=await page.evaluate(async path=>(await fetch(path)).json(),`/groups/${id}/expenses/export/json`);
 const csv=await page.evaluate(async path=>(await fetch(path)).text(),`/groups/${id}/expenses/export/csv`);
 assert.equal(data.expenses.length,1);assert.equal(data.expenses[0].amount,6000);assert.equal(data.participants.length,3);assert(csv.includes('Fictional notebooks'));
 await page.reload();await page.getByTestId('expense-card').filter({hasText:'Fictional notebooks'}).waitFor();
 await page.goto(`${origin}/groups/${id}/expenses/${data.expenses[0].id}/edit`);await page.getByRole('button',{name:'Delete',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Yes',exact:true}).click();await page.waitForURL(/\/groups\/[^/]+\/expenses$/);assert.equal(await page.getByTestId('expense-card').count(),0);
 assert.deepEqual([...outside],[]);
 await context.close();
 return [...outside];
}
