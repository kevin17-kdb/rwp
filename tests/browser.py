"""Optional browser smoke test. Set CHROMIUM to use an existing browser."""
import os, json
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    tab=browser.new_page()
    errors=[]
    tab.on('pageerror',lambda e:errors.append(str(e)))
    tab.goto(Path('index.html').resolve().as_uri())
    assert '407 ms' in tab.inner_text('#stats')
    tab.click('#inject')
    assert 'Missing 105927171666' in tab.inner_text('#detail')
    tab.click('#inject')
    tab.set_input_files('#file','tests/incident.csv')
    tab.wait_for_selector('text=incident.csv')
    assert '2 / 4' in tab.inner_text('#stats')
    with tab.expect_download() as d:
        tab.click('#export')
    assert json.loads(d.value.path().read_text())['blocked']==2
    tab.get_by_text('Event log',exact=True).first.click()
    tab.select_option('#filter',label='Decisions')
    assert tab.locator('#rows tbody tr').count()==4
    with tab.expect_download() as d:
        tab.click('#csv')
    tab.set_input_files('#file',str(d.value.path()))
    tab.wait_for_function("document.querySelector('section').hidden===false")
    assert '60 ms' in tab.inner_text('#stats')
    tab.click('#sample')
    tab.click('[data-ms="500"]')
    assert '0 intervals' in tab.inner_text('#stats')
    tab.set_viewport_size({'width':390,'height':844})
    assert tab.evaluate('document.documentElement.scrollWidth')<=390
    tab.get_by_text('Recovery lab',exact=True).click()
    assert '46583.30' in tab.inner_text('#books')
    assert '46580.00' in tab.inner_text('#books')
    assert tab.evaluate('document.documentElement.scrollWidth')<=390
    tab.click('#firstFix')
    assert '128 / 199' in tab.inner_text('#position')
    tab.select_option('#length','0')
    assert tab.is_disabled('#firstError')
    tab.click('#example')
    with tab.expect_download() as d:
        tab.click('#saveLab')
    assert json.loads(d.value.path().read_text())['wrongBest']==1
    assert not errors,errors
    browser.close()
    print('Browser tests passed')
