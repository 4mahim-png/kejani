import json, os, subprocess, time, sys
from playwright.sync_api import sync_playwright, expect
os.chdir(os.path.join(os.path.dirname(__file__), '..'))
env = dict(os.environ, PORT='3111', DATA_FILE='/tmp/kj-e2e.json')
if os.path.exists(env['DATA_FILE']): os.remove(env['DATA_FILE'])
start = lambda: subprocess.Popen(['node', 'dist/server.js'], env=env)
srv = start(); time.sleep(1)
URL = 'http://localhost:3111'
errors, frames = [], {}
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    pages = []
    for i, name in enumerate(['Host', 'Mitali', 'Sumon', 'Ritu']):
        pg = b.new_context(viewport={'width': 390, 'height': 844} if i == 1 else {'width': 1366, 'height': 800}).new_page()
        frames[name] = []
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('websocket', lambda ws, n=name: ws.on('framereceived', lambda f: frames[n].append(f)))
        pages.append(pg)
    host = pages[0]
    host.goto(URL); host.screenshot(path='/tmp/s-landing.png')
    host.get_by_label('Nickname').fill('Host'); host.get_by_role('button', name='Create Room').click()
    link = host.get_by_label('Invitation link').input_value()
    for pg, n in zip(pages[1:], ['Mitali', 'Sumon', 'Ritu']):
        pg.goto(link); pg.get_by_label('Nickname').fill(n); pg.get_by_role('button', name='Join Room').click()
        pg.get_by_role('button', name='I’m ready').click()
    host.screenshot(path='/tmp/s-lobby.png')
    host.get_by_role('button', name='Start Game').click()
    for pg in pages: expect(pg.get_by_text('Your secret role')).to_be_visible()
    host.get_by_role('button', name='Next phase').click()
    for pg in pages: expect(pg.get_by_role('button', name='Tea Stall')).to_be_enabled()
    host.get_by_role('button', name='Tea Stall').click()
    host.screenshot(path='/tmp/s-game.png')
    host.get_by_role('tab', name='Evidence').click(); host.get_by_text('What the tea-wala saw').click()
    host.get_by_role('button', name='Share with all').last.click() if False else host.locator('details.clue', has_text='tea-wala').get_by_role('button', name='Share with all').click()
    host.screenshot(path='/tmp/s-board.png')
    host.get_by_label('Message').fill('তুই চোর!'); host.get_by_role('button', name='Send').click()
    for pg in pages[2:]: expect(pg.get_by_text('তুই চোর!')).to_be_visible()
    m = pages[1]
    m.get_by_role('button', name='💬 Chat').click(); expect(m.get_by_text('তুই চোর!')).to_be_visible()
    m.get_by_role('button', name='Proof koi?').click(); m.screenshot(path='/tmp/s-mobile-chat.png')
    expect(host.locator('.msg', has_text='Proof koi?')).to_be_visible()
    m.get_by_role('button', name='💬 Chat').click(); m.screenshot(path='/tmp/s-mobile.png')
    assert m.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'mobile overflow'
    pages[2].reload(); expect(pages[2].get_by_text('Your secret role')).to_be_visible()
    # server restart: seats and match survive
    time.sleep(1); srv.terminate(); srv.wait(); srv = start(); time.sleep(3)
    for pg in pages: expect(pg.get_by_text('Connecting…')).to_be_hidden(timeout=10000)
    host.get_by_role('button', name='Next phase').click(); expect(host.locator('.phasebar b')).to_have_text('Open Discussion')
    host.get_by_role('button', name='Next phase').click()
    for pg in pages: expect(pg.get_by_text('Who took the chain?')).to_be_visible()
    for fs in frames.values():
        assert not any('culpritId' in f for f in fs), 'answer leaked before reveal'
    pages[3].screenshot(path='/tmp/s-vote.png')
    for pg in pages:
        pg.locator('.vote button').first.click(); pg.get_by_role('button', name='Lock my vote').click()
    for pg in pages: expect(pg.get_by_text('The thief was…')).to_be_visible()
    time.sleep(3); host.screenshot(path='/tmp/s-result.png')
    host.get_by_role('button', name='Rematch').click()
    for pg in pages: expect(pg.get_by_text('Room code')).to_be_visible()
    pages[3].get_by_role('button', name='Leave').click(); expect(host.get_by_text('Players (3/10)')).to_be_visible()
    b.close()
  assert not errors, errors
  print('E2E PASSED')
finally:
  srv.terminate()
