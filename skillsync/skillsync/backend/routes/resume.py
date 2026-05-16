from flask import Blueprint, request, jsonify, render_template, redirect, url_for, session
from models import db, Resume
from services.ai_service import parse_resume_from_pdf, calculate_ats_score
import json
import os
import tempfile
import fitz  # PyMuPDF

resume_bp = Blueprint('resume', __name__)

def login_required(f):
    from functools import wraps
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return redirect(url_for('auth.login'))
        return f(*args, **kwargs)
    return decorated_function

@resume_bp.route('/resume')
@login_required
def list_resumes():
    user_id = session['user_id']
    resumes = Resume.query.filter_by(user_id=user_id).all()
    return render_template('resume_list.html', resumes=resumes)

@resume_bp.route('/resume/new', methods=['GET', 'POST'])
@login_required
def create_resume():
    if request.method == 'POST':
        title = request.form.get('title')
        template_id = request.form.get('template_id', 'modern')
        
        # Initial empty content structure
        content = {
            'personal_info': {},
            'education': [],
            'experience': [],
            'skills': []
        }
        
        new_resume = Resume(
            title=title,
            content=content,
            template_id=template_id,
            user_id=session['user_id']
        )
        db.session.add(new_resume)
        db.session.commit()
        
        return redirect(url_for('resume.edit_resume', resume_id=new_resume.id))
        
    return render_template('resume_create.html')

@resume_bp.route('/resume/<int:resume_id>/edit', methods=['GET', 'POST'])
@login_required
def edit_resume(resume_id):
    resume = Resume.query.get_or_404(resume_id)
    if resume.user_id != session['user_id']:
        return redirect(url_for('resume.list_resumes'))
        
    if request.method == 'POST':
        # Handle JSON updates from frontend builder
        if request.is_json:
            data = request.get_json()
            resume.content = data.get('content')
            db.session.commit()
            return jsonify({'status': 'success'})
            
        # Handle form updates if any
        resume.title = request.form.get('title', resume.title)
        db.session.commit()
        
    return render_template('resume_builder.html', resume=resume)

@resume_bp.route('/resume/<int:resume_id>/delete', methods=['POST'])
@login_required
def delete_resume(resume_id):
    resume = Resume.query.get_or_404(resume_id)
    if resume.user_id == session['user_id']:
        db.session.delete(resume)
        db.session.commit()
    return redirect(url_for('resume.list_resumes'))

@resume_bp.route('/resume/generate', methods=['POST'])
@login_required
def generate_content():
    data = request.get_json()
    job_title = data.get('job_title')
    
    from services.ai_service import generate_resume_content
    generated_text = generate_resume_content(job_title, {})
    
    # Clean up the response to ensure it's valid JSON
    import json
    try:
        # Remove markdown code blocks if present
        clean_text = generated_text.replace('```json', '').replace('```', '').strip()
        content = json.loads(clean_text)
        return jsonify({'status': 'success', 'data': content})
    except Exception as e:
        return jsonify({'status': 'error', 'message': str(e)})

@resume_bp.route('/resume/upload', methods=['POST'])
@login_required
def upload_resume():
    if 'pdf_file' not in request.files:
        return jsonify({'status': 'error', 'message': 'No file uploaded'})
        
    file = request.files['pdf_file']
    if file.filename == '':
        return jsonify({'status': 'error', 'message': 'No selected file'})
        
    if file and file.filename.endswith('.pdf'):
        # Save temp
        fd, path = tempfile.mkstemp(suffix='.pdf')
        try:
            with os.fdopen(fd, 'wb') as f:
                file.save(f)
            
            # Extract text
            text = ""
            with fitz.open(path) as doc:
                for page in doc:
                    text += page.get_text()
                    
            if not text.strip():
                return jsonify({'status': 'error', 'message': 'Could not extract text from this PDF. Please ensure it is not an image.'})
                    
            # AI parsing
            parsed_data = parse_resume_from_pdf(text)
            
            if not parsed_data:
                return jsonify({'status': 'error', 'message': 'Failed to parse resume'})
                
            new_resume = Resume(
                title=f"Uploaded: {file.filename}",
                content=parsed_data,
                template_id='modern',
                user_id=session['user_id']
            )
            db.session.add(new_resume)
            db.session.commit()
            
            return jsonify({'status': 'success', 'redirect': url_for('resume.edit_resume', resume_id=new_resume.id)})
            
        except Exception as e:
            return jsonify({'status': 'error', 'message': str(e)})
        finally:
            os.remove(path)
            
    return jsonify({'status': 'error', 'message': 'Invalid file type'})

@resume_bp.route('/resume/<int:resume_id>/ats', methods=['POST'])
@login_required
def ats_check(resume_id):
    resume = Resume.query.get_or_404(resume_id)
    if resume.user_id != session['user_id']:
        return jsonify({'status': 'error', 'message': 'Unauthorized'})
        
    data = request.get_json()
    job_description = data.get('job_description')
    
    if not job_description:
        return jsonify({'status': 'error', 'message': 'No job description provided'})
        
    resume_text = json.dumps(resume.content)
    result = calculate_ats_score(resume_text, job_description)
    
    if result:
        resume.ats_score = result.get('match_percentage')
        resume.ats_feedback = result
        db.session.commit()
        return jsonify({'status': 'success', 'data': result})
        
    return jsonify({'status': 'error', 'message': 'Failed to calculate ATS score'})

@resume_bp.route('/resume/<int:resume_id>/download')
@login_required
def download_resume(resume_id):
    import pdfkit
    
    resume = Resume.query.get_or_404(resume_id)
    if resume.user_id != session['user_id']:
        return redirect(url_for('resume.list_resumes'))
    
    # Render the resume to HTML first
    rendered_html = render_template('resume_pdf.html', resume=resume)
    
    # Configure pdfkit (assuming wkhtmltopdf is in PATH)
    # If not in PATH, you might need: config = pdfkit.configuration(wkhtmltopdf='/path/to/wkhtmltopdf')
    try:
        pdf = pdfkit.from_string(rendered_html, False)
        
        from flask import make_response
        response = make_response(pdf)
        response.headers['Content-Type'] = 'application/pdf'
        response.headers['Content-Disposition'] = f'attachment; filename={resume.title}.pdf'
        return response
    except Exception as e:
        return f"Error generating PDF: {str(e)}", 500
