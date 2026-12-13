FROM scratch AS installer
ADD --checksum=sha256:f3b60b20ffaadd4415ed7957212a38ac63fa4c5fa375bd0f4a797777940fad13 https://files.pythonhosted.org/packages/07/25/ee8c38ae72d66b844ce8eb9711ba905dba21ca1a8a0c960057c41cd23337/pip-26.3-py3-none-any.whl /wheels/pip-26.3-py3-none-any.whl
FROM utilibre-simplelogin:ubuntu-security-20261207
USER root
RUN --network=none --mount=type=bind,from=installer,source=/wheels,target=/wheels,readonly <<'SH'
set -eu
export PIP_DISABLE_PIP_VERSION_CHECK=1
base=/root/.local/share/uv/python/cpython-3.12.8-linux-x86_64-gnu/bin/python3.12
PYTHONPATH=/wheels/pip-26.3-py3-none-any.whl /code/.venv/bin/python -m pip check >/tmp/dependency-check-before || test "$?" = 1
# Production uses the prebuilt virtual environment. uv supplies the installer for the build.
"$base" -m pip uninstall -y --break-system-packages pip
"$base" -c 'from importlib.util import find_spec;assert find_spec("pip") is None'
PYTHONPATH=/wheels/pip-26.3-py3-none-any.whl /code/.venv/bin/python -m pip uninstall -y pytest pytest-cov pre-commit black djlint pylint ruff
PYTHONPATH=/wheels/pip-26.3-py3-none-any.whl /code/.venv/bin/python -m pip check >/tmp/dependency-check-after || test "$?" = 1
cmp /tmp/dependency-check-before /tmp/dependency-check-after
cat /tmp/dependency-check-after
rm /tmp/dependency-check-before /tmp/dependency-check-after
SH
USER 1000:1000
