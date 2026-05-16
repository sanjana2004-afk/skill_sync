from flask_sqlalchemy import SQLAlchemy
from datetime import datetime

db = SQLAlchemy()

class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password_hash = db.Column(db.String(128))
    resumes = db.relationship('Resume', backref='user', lazy=True)
    interviews = db.relationship('Interview', backref='user', lazy=True)

    def __repr__(self):
        return f'<User {self.username}>'

class Resume(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    title = db.Column(db.String(100), nullable=False)
    content = db.Column(db.JSON, nullable=False)  # Stores resume data as JSON
    template_id = db.Column(db.String(50), nullable=False)
    ats_score = db.Column(db.Integer, nullable=True)
    ats_feedback = db.Column(db.JSON, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)

    def __repr__(self):
        return f'<Resume {self.title}>'

class Interview(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    job_role = db.Column(db.String(100), nullable=False)
    company = db.Column(db.String(100), nullable=True)
    interview_type = db.Column(db.String(50), default='Technical')
    score = db.Column(db.Float)
    feedback = db.Column(db.Text)
    qa_pairs = db.Column(db.JSON, nullable=True) # To store detailed Q&A feedback
    share_uuid = db.Column(db.String(36), unique=True, nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)

    def __repr__(self):
        return f'<Interview {self.job_role}>'
