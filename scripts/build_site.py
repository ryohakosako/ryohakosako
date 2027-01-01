"""Build the public portal from an explicit list of files and public records."""
import json
import os
import re
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JST = timezone(timedelta(hours=9))


def history(repo, run_id, token):
    url = f'https://api.github.com/repos/{repo}/actions/workflows/deploy.yml/runs?branch=main&per_page=100'
    runs = {}
    page = 1
    while True:
        req = urllib.request.Request(f'{url}&page={page}', headers={
            'Authorization': f'Bearer {token}', 'Accept': 'application/vnd.github+json',
            'User-Agent': 'ryoha-portal-builder',
        })
        with urllib.request.urlopen(req, timeout=30) as response:
            batch = json.load(response)['workflow_runs']
        for run in batch:
            if run['event'] in ('push', 'workflow_dispatch'):
                runs[run['id']] = run
        if len(batch) < 100:
            break
        page += 1

    counts, entries = {}, []
    for run in sorted(runs.values(), key=lambda r: (r['created_at'], r['id'])):
        dt = datetime.fromisoformat(run['created_at'].replace('Z', '+00:00')).astimezone(JST)
        day = dt.strftime('%y.%m.%d')
        counts[day] = counts.get(day, 0) + 1
        if run['id'] != run_id and run['conclusion'] != 'success':
            continue
        sha = run['head_sha']
        message = (run.get('head_commit') or {}).get('message') or '更新内容の記録なし'
        entries.append(dict(version=f'v{day}.{counts[day]}', updated=dt.strftime('%Y/%m/%d'),
                            updatedAt=dt.isoformat(timespec='seconds'), commit=sha[:7],
                            commitUrl=f'https://github.com/{repo}/commit/{sha}',
                            message=message.splitlines()[0], runId=run['id']))
        if run['id'] == run_id:
            return entries[::-1]
    if entries and os.environ.get('GITHUB_EVENT_NAME') == 'schedule':
        return entries[::-1]
    raise RuntimeError('Current main workflow run not found')


def build(root, entries):
    out = root / '_site'
    out.mkdir(exist_ok=False)

    def read(name):
        path = root / name
        if path.resolve() != path or not path.is_file():
            raise ValueError(f'Invalid input: {name}')
        return path.read_bytes()

    def write(name, value):
        dest = out / name
        dest.parent.mkdir(parents=True, exist_ok=True)
        if not isinstance(value, bytes):
            value = json.dumps(value, ensure_ascii=False, indent=2).encode()
        dest.write_bytes(value)

    for name in ['scripts/markdown-it.min.js', 'scripts/shot-policy.js', 'logo.png', 'favicon.png', 'style.css', 'changelog/index.html',
                 'changelog/script.js', 'changelog/style.css']:
        content = read(name)
        if name == 'changelog/index.html':
            content = content.replace(b'</head>', b'<link rel="icon" type="image/png" href="../favicon.png">\n</head>')
        write(name, content)

    current = entries[0]
    index = read('index.html').decode()
    index = index.replace('<dialog id="editor"></dialog>', '')
    index = index.replace('<span id="local"></span>', '<a href="changelog/" title="更新履歴">' + current['version'] + '</a>')
    write('index.html', index.encode())
    app = read('app.js').decode()
    app = re.sub(r"^ *(?:const admin=|if\(admin\)|else if\(location.hostname).*",'', app, flags=re.M)
    app = re.sub(r"\$\{admin\?.*?:''\}", '', app)
    app = app.replace("admin?'private.json':'posts.json'", "'posts.json'")
    app = app.replace("(admin?'private/':'images/')", "'images/'")
    if 'private' in app or 'admin' in app:
        raise ValueError('Unexpected local references')
    write('app.js', app.encode())

    data = json.loads(read('posts.json'))
    fields = 'id art title body tags links images imageWidths cover date created updated status pin kind pinOrder manualCover versionUrl changelogUrl shotDays shotDelay shot thumbnailMode shotKey'.split()
    posts = []
    for p in data['posts']:
        if p.get('status') != 'public':
            raise ValueError('Non-public record in public input')
        if p.get('thumbnailMode') == 'none':
            p.pop('shot', None)
            p.pop('shotKey', None)
        if p.get('shot') and not re.fullmatch(r'[a-f0-9-]{36}', p['shot']['id']):
            raise ValueError('Invalid thumbnail ID')
        posts.append({k: p[k] for k in fields if k in p})
        for image in p['images']:
            if not re.fullmatch(r'[a-f0-9-]{36}', image):
                raise ValueError('Invalid image ID')
            for suffix in ['.webp', '-s.webp']:
                name = f'images/{image}{suffix}'
                raw = read(name)
                if raw[:4] != b'RIFF' or raw[8:12] != b'WEBP':
                    raise ValueError('Invalid WebP')
                write(name, raw)
    visible = {t for p in posts for t in p.get('tags', [])}
    order = [t for t in data.get('tagOrder', []) if t in visible]
    payload = dict(posts=posts, tagOrder=order) if order else dict(posts=posts)
    urls = {k: v for k, v in data.get('characterUrls', {}).items()
            if re.fullmatch(r'oc:[a-z][a-z0-9_-]{0,63}', k)
            and isinstance(v, str) and v.startswith('https://ryohakosako.github.io/ryohaoc/')}
    if urls:
        payload['characterUrls'] = urls
    texts = {k: v for k, v in data.get('characterTexts', {}).items()
             if re.fullmatch(r'oc:[a-z][a-z0-9_-]{0,63}', k) and isinstance(v, str) and v.strip()}
    if texts:
        payload['characterTexts'] = texts
    write('posts.json', payload)
    write('app-info.json', {'name': re.search('<title>(.*?)</title>', index)[1]})
    write('version.json', {k: current[k] for k in ('version', 'updated', 'updatedAt', 'commit')})
    write('changelog.json', entries)
    print(current['version'], len(posts), 'public posts')


if __name__ == '__main__':
    build(ROOT, history(os.environ['GITHUB_REPOSITORY'], int(os.environ['GITHUB_RUN_ID']),
                        os.environ['GITHUB_TOKEN']))
