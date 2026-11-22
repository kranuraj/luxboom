"""Prints only the engine's public shape (names, parameters, docstrings), never its code."""
import inspect
import scan

e = scan._engine
for name, obj in vars(e).items():
    if name.startswith("_") or inspect.ismodule(obj):
        continue
    if inspect.isfunction(obj) or inspect.isclass(obj):
        sig = ""
        try:
            sig = str(inspect.signature(obj))
        except (TypeError, ValueError):
            pass
        print(f"{name}{sig}\n    {(inspect.getdoc(obj) or '').splitlines()[0] if inspect.getdoc(obj) else ''}")
    elif isinstance(obj, (int, float, str, tuple)):
        print(f"{name} = {obj!r}")
