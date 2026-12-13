FROM utilibre-simplelogin:glibc-3.19-20261212
USER root
COPY framework-sitecustomize.py /tmp/framework-sitecustomize.py
RUN set -eu; \
    SP=/code/.venv/lib/python3.12/site-packages; \
    cp -a "$SP/pkg_resources" /tmp/pkg_resources; \
    /code/.venv/bin/python -m ensurepip --upgrade; \
    /code/.venv/bin/python -m pip install --no-cache-dir --no-deps \
      Flask==3.1.3 Werkzeug==3.1.9 Jinja2==3.1.6 MarkupSafe==3.0.4 \
      itsdangerous==2.2.0 click==8.1.8 blinker==1.9.0 Mako==1.4.3 \
      Flask-Login==0.6.3 Flask-Admin==1.6.1 Flask-WTF==1.2.2 WTForms==3.2.2 \
      Flask-DebugToolbar==0.16.0 \
      setuptools==84.1.0; \
    /code/.venv/bin/python -m pip install --no-cache-dir ipython==9.19.1; \
    cp -a /tmp/pkg_resources "$SP/pkg_resources"; \
    sed -i 's/^from wtforms\.fields\.html5 import EmailField$/from wtforms.fields import EmailField/' /code/app/dashboard/views/mailbox.py; \
    sed -i 's#app.register_blueprint(oauth_bp, url_prefix="/oauth2")#app.register_blueprint(oauth_bp, url_prefix="/oauth2", name="oauth2")#' /code/simplelogin_app.py; \
    sed -i 's/if "\." in name:/if False and "." in name:/' /code/.venv/lib/python3.12/site-packages/flask/sansio/blueprints.py; \
    cp /tmp/framework-sitecustomize.py /code/.venv/lib/python3.12/site-packages/sitecustomize.py; \
    rm -rf /root/.cache/pip /tmp/framework-sitecustomize.py /tmp/pkg_resources \
      /code/.venv/lib/python3.12/site-packages/pip \
      /code/.venv/lib/python3.12/site-packages/pip-*.dist-info \
      /code/.venv/bin/pip /code/.venv/bin/pip3 /code/.venv/bin/pip3.12; \
    /code/.venv/bin/python -c "from importlib.metadata import version; import flask, werkzeug, jinja2, flask_sqlalchemy, flask_login, flask_admin, flask_wtf, flask_migrate, flask_limiter, flask_profiler, flask_cors, flask_httpauth; print(version('flask'), version('werkzeug'), version('jinja2'), version('flask-sqlalchemy'), version('sqlalchemy'))"
USER 1000:1000
