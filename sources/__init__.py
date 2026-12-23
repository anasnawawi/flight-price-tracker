"""Fare sources. Each source is one module with a class named Source.

Pick one with the FARE_SOURCE environment variable (or --source). The script never
needs to know which site or API is behind it. See sources/template.py to add one.
"""
import importlib


def load(name, **kw):
    mod = importlib.import_module(f"sources.{name}")
    return mod.Source(**kw)
