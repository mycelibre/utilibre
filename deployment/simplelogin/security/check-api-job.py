"""Verify authenticated API and a normal queued job on the isolated fixture."""
import json
import os

import arrow
from app.constants import JobType
from app.db import Session
from app.models import ApiKey, Job, JobState, User
from job_runner import execute
from server import create_app

url = 'https://simplelogin.example.invalid'
assert os.environ['URL'] == url
assert os.environ['DB_URI'] == 'postgresql+psycopg2://postgres@127.0.0.1:5432/simplelogin'
assert os.environ['NOT_SEND_EMAIL'] == '1'
app = create_app()
with app.app_context():
    user = User.get_by(email='curator@example.org')
    assert user is not None
    api_key = ApiKey.create(user_id=user.id, name='Isolated regression', commit=True)
    headers = {'Authentication': api_key.code}
    client = app.test_client()
    result = client.get('/api/user_info', base_url=url, headers=headers)
    assert result.status_code == 200 and result.json['email'] == user.email
    assert client.get('/api/user_info', base_url=url).status_code == 401
    api_key.delete(api_key.id)
    job = Job.create(name=JobType.ONBOARDING_1.value, payload={'user_id': user.id},
                     run_at=arrow.now().shift(minutes=-1), commit=True)
    job_id = job.id
    assert not user.notification

execute()
with app.app_context():
    Session.expire_all()
    job = Job.get(job_id)
    assert job.state == JobState.done.value
    assert job.taken_at is not None and job.attempts == 1
print(json.dumps({'authenticated_api_key': True, 'job_claim_and_completion': True}))
