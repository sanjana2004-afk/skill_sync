from flask import Blueprint, request, jsonify, render_template, redirect, url_for, session
from models import db, Interview
from services.ai_service import generate_interview_questions, evaluate_interview_answers
import json
import uuid

interview_bp = Blueprint('interview', __name__)

def login_required(f):
    from functools import wraps
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return redirect(url_for('auth.login'))
        return f(*args, **kwargs)
    return decorated_function

@interview_bp.route('/interview')
@login_required
def index():
    user_id = session['user_id']
    interviews = Interview.query.filter_by(user_id=user_id).order_by(Interview.created_at.desc()).all()
    return render_template('interview_list.html', interviews=interviews)

@interview_bp.route('/interview/new', methods=['GET', 'POST'])
@login_required
def new_interview():
    if request.method == 'POST':
        job_role = request.form.get('job_role')
        company = request.form.get('company', '')
        interview_type = request.form.get('interview_type', 'Technical')
        
        # Generate questions using AI
        questions_json = generate_interview_questions(job_role, company, interview_type)
        
        try:
            # Clean up JSON string if needed
            clean_json = questions_json.replace('```json', '').replace('```', '').strip()
            questions = json.loads(clean_json)
        except:
            # Fallback questions if AI fails
            questions = [
                "Tell me about yourself.",
                "What are your strengths and weaknesses?",
                "Why do you want this role?",
                "Describe a challenging project you worked on.",
                "Where do you see yourself in 5 years?"
            ]

        # Store in session for the interview process
        session['current_interview'] = {
            'job_role': job_role,
            'company': company,
            'interview_type': interview_type,
            'questions': questions,
            'current_question_index': 0,
            'answers': []
        }
        
        return redirect(url_for('interview.session_view'))
        
    return render_template('interview_setup.html')

@interview_bp.route('/interview/session')
@login_required
def session_view():
    if 'current_interview' not in session:
        return redirect(url_for('interview.new_interview'))
    
    data = session['current_interview']
    current_index = data['current_question_index']
    questions = data['questions']
    
    if current_index >= len(questions):
        return redirect(url_for('interview.complete'))
        
    current_question = questions[current_index]
    
    return render_template('interview_session.html', 
                         question=current_question, 
                         index=current_index + 1, 
                         total=len(questions))

@interview_bp.route('/interview/answer', methods=['POST'])
@login_required
def submit_answer():
    if 'current_interview' not in session:
        return jsonify({'status': 'error', 'message': 'No active interview'})
        
    answer = request.form.get('answer')
    data = session['current_interview']
    
    # Store answer
    data['answers'].append({
        'question': data['questions'][data['current_question_index']],
        'answer': answer
    })
    
    # Move to next question
    data['current_question_index'] += 1
    session['current_interview'] = data
    
    return jsonify({'status': 'success'})

@interview_bp.route('/interview/complete')
@login_required
def complete():
    if 'current_interview' not in session:
        return redirect(url_for('interview.index'))
        
    data = session['current_interview']
    
    # Evaluate answers with AI
    evaluation = evaluate_interview_answers(data['answers'])
    
    score = 0.0
    feedback = "Failed to evaluate answers."
    qa_pairs = data['answers']
    
    if evaluation:
        score = float(evaluation.get('overall_score', 0))
        feedback = evaluation.get('overall_feedback', '')
        qa_pairs = evaluation.get('detailed_feedback', data['answers'])
    
    share_uuid = str(uuid.uuid4())
    
    interview = Interview(
        job_role=data['job_role'],
        company=data.get('company', ''),
        interview_type=data.get('interview_type', 'Technical'),
        score=score,
        feedback=feedback,
        qa_pairs=qa_pairs,
        share_uuid=share_uuid,
        user_id=session['user_id']
    )
    
    db.session.add(interview)
    db.session.commit()
    
    # Clear session
    session.pop('current_interview', None)
    
    return render_template('interview_result.html', interview=interview)

@interview_bp.route('/interview/share/<share_uuid>')
def share(share_uuid):
    interview = Interview.query.filter_by(share_uuid=share_uuid).first_or_404()
    return render_template('interview_result.html', interview=interview, is_shared=True)
