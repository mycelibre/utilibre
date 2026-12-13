"""Compatibility shims so the legacy SQLAlchemy 1.3 stack runs on Flask 3.

SimpleLogin pins Flask-SQLAlchemy 2.5.1 and SQLAlchemy 1.3.24.  Flask 3 removed
the private context-stack names and ``Markup`` that those releases still import.
The shims below expose the current context proxies under the old names.  They do
not change request handling, sessions, SQLAlchemy or any application model.
"""
import flask
import flask.globals

def _context_stack(proxy):
    class _Stack:
        @property
        def top(self):
            try:
                return proxy._get_current_object()
            except Exception:
                return None
    return _Stack()

if not hasattr(flask, "_app_ctx_stack"):
    from flask.globals import app_ctx
    flask._app_ctx_stack = _context_stack(app_ctx)
if not hasattr(flask, "_request_ctx_stack"):
    from flask.globals import request_ctx
    flask._request_ctx_stack = _context_stack(request_ctx)
if not hasattr(flask.globals, "_app_ctx_stack"):
    flask.globals._app_ctx_stack = flask._app_ctx_stack
if not hasattr(flask.globals, "_request_ctx_stack"):
    flask.globals._request_ctx_stack = flask._request_ctx_stack
if not hasattr(flask, "Markup"):
    from markupsafe import Markup
    flask.Markup = Markup
if not hasattr(flask, "escape"):
    from markupsafe import escape
    flask.escape = escape
if not hasattr(flask.Flask, "before_first_request"):
    def _before_first_request(self, f):
        state = {"done": False}
        @self.before_request
        def _run_once():
            if not state["done"]:
                state["done"] = True
                return f()
        return f
    flask.Flask.before_first_request = _before_first_request
