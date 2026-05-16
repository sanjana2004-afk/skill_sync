from flask import Flask, render_template, jsonify
from flask_cors import CORS
import os

app = Flask(__name__, 
            template_folder='../frontend/templates',
            static_folder='../frontend/static')
CORS(app)

app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'dev_key')
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///skillsync.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

from models import db
db.init_app(app)

with app.app_context():
    db.create_all()

from routes.auth import auth_bp
from routes.resume import resume_bp
from routes.interview import interview_bp

app.register_blueprint(auth_bp)
app.register_blueprint(resume_bp)
app.register_blueprint(interview_bp)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/health')
def health_check():
    return jsonify({'status': 'healthy', 'message': 'SKILLSYNC Backend is running'})

if __name__ == '__main__':
    app.run(debug=True, port=5000)
