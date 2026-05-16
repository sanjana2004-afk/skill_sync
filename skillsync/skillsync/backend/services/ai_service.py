import google.generativeai as genai
import os

# Configure API key
genai.configure(api_key=os.environ.get('GOOGLE_API_KEY'))

def generate_resume_content(job_title, current_content):
    """
    Generates resume content based on job title and existing content.
    """
    model = genai.GenerativeModel('gemini-pro')
    
    prompt = f"""
    You are a professional resume writer. Generate a professional summary and a list of 5 key skills for a {job_title}.
    
    Return the response in JSON format with the following structure:
    {{
        "summary": "Professional summary text...",
        "skills": ["Skill 1", "Skill 2", "Skill 3", "Skill 4", "Skill 5"]
    }}
    """
    
    try:
        response = model.generate_content(prompt)
        return response.text
    except Exception as e:
        print(f"Error generating content: {e}")
        return None

def generate_interview_questions(job_role, company=None, interview_type='Technical'):
    """
    Generates interview questions for a specific role.
    """
    model = genai.GenerativeModel('gemini-pro')
    
    company_context = f" at {company}" if company else ""
    
    prompt = f"""
    Generate 5 {interview_type.lower()} interview questions for a {job_role} position{company_context}.
    Return the response as a JSON array of strings.
    """
    
    try:
        response = model.generate_content(prompt)
        return response.text
    except Exception as e:
        print(f"Error generating questions: {e}")
        return None

def evaluate_interview_answers(qa_pairs):
    """
    Evaluates interview answers and returns score and detailed feedback.
    qa_pairs is a list of dicts: [{'question': '...', 'answer': '...'}]
    """
    model = genai.GenerativeModel('gemini-pro')
    
    import json
    qa_text = json.dumps(qa_pairs, indent=2)
    
    prompt = f"""
    You are an expert technical interviewer. Evaluate the following interview questions and the candidate's answers.
    For each answer, provide constructive feedback. Also provide an overall score out of 100 and an overall summary.
    
    Q&A Pairs:
    {qa_text}
    
    Return the response strictly in JSON format with the following structure:
    {{
        "overall_score": 85,
        "overall_feedback": "Strong performance...",
        "detailed_feedback": [
            {{
                "question": "The question asked...",
                "feedback": "Your answer was good because...",
                "score": 8
            }}
        ]
    }}
    """
    
    try:
        response = model.generate_content(prompt)
        text = response.text
        start = text.find('{')
        end = text.rfind('}') + 1
        if start != -1 and end != 0:
            clean_text = text[start:end]
            return json.loads(clean_text)
        return None
    except Exception as e:
        import traceback
        print(f"Error evaluating answers: {e}")
        traceback.print_exc()
        return None

def calculate_ats_score(resume_text, job_description):
    """
    Calculates ATS match score against a job description.
    """
    model = genai.GenerativeModel('gemini-pro')
    
    prompt = f"""
    Act as an Applicant Tracking System (ATS). Analyze the following resume text against the provided job description.
    Calculate a match percentage (0-100) and identify missing keywords that the candidate should add.
    
    Job Description:
    {job_description}
    
    Resume Text:
    {resume_text}
    
    Return the response strictly in JSON format with the following structure:
    {{
        "match_percentage": 75,
        "missing_keywords": ["Python", "Docker", "Agile"],
        "feedback": "Your resume matches well, but lacks emphasis on cloud technologies."
    }}
    """
    
    try:
        response = model.generate_content(prompt)
        text = response.text
        start = text.find('{')
        end = text.rfind('}') + 1
        if start != -1 and end != 0:
            clean_text = text[start:end]
            import json
            return json.loads(clean_text)
        return None
    except Exception as e:
        import traceback
        print(f"Error calculating ATS: {e}")
        traceback.print_exc()
        return None

def parse_resume_from_pdf(pdf_text):
    """
    Extracts structured resume data from raw PDF text.
    """
    model = genai.GenerativeModel('gemini-pro')
    
    prompt = f"""
    Extract structured information from the following raw resume text.
    Map it to the following JSON structure:
    {{
        "personal_info": {{"name": "", "email": "", "phone": "", "location": ""}},
        "education": [{{"degree": "", "school": "", "year": ""}}],
        "experience": [{{"role": "", "company": "", "duration": "", "description": ""}}],
        "skills": ["skill1", "skill2"]
    }}
    
    Raw Resume Text:
    {pdf_text}
    """
    
    try:
        response = model.generate_content(prompt)
        text = response.text
        start = text.find('{')
        end = text.rfind('}') + 1
        if start != -1 and end != 0:
            clean_text = text[start:end]
            import json
            return json.loads(clean_text)
        return None
    except Exception as e:
        import traceback
        print(f"Error parsing resume: {e}")
        traceback.print_exc()
        return None
