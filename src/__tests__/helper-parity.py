import importlib.util, json, sys
spec = importlib.util.spec_from_file_location('h', 'public/helper/convertflow-helper.py'); h = importlib.util.module_from_spec(spec); spec.loader.exec_module(h)
cases = json.loads(sys.stdin.read())
print(json.dumps([h.build_args(h.clean_opts({'url': 'https://example.com/v', **c})) for c in cases]))
