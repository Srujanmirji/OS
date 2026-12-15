from pathlib import Path
import json, re
root = Path(__file__).resolve().parents[1]
required = ['README.md','AGENTS.md','TASKS.md','prompts/00-START-HERE.md']
for name in required: assert (root/name).is_file(), name
skills = list(root.glob('.agents/skills/*/SKILL.md'))
assert len(skills) == 16, len(skills)
for p in skills:
    s = p.read_text()
    assert s.startswith('---\nname: '+p.parent.name+'\n'), p
    assert re.search(r'^description: .+',s,re.M),p
    for ref in re.findall(r'`(\.\./\.\./\.\./docs/[^`]+)`',s):
        assert (p.parent/ref).is_file(), (p,ref)
for p in root.glob('templates/*.json'): json.loads(p.read_text())
assert len(list(root.glob('docs/*.md'))) == 19
print(f'Kit validation passed: {len(skills)} skills, 19 docs, JSON templates and references.')
