window.NEXTGEN_COURSES = [
  {
    id: 'java-full-stack', title: 'Java Full Stack Development', category: 'Development', level: 'Beginner-friendly',
    duration: '6 months', mode: ['Online', 'Classroom'], fee: '₹48,000', icon: 'JAVA', image: '/assets/images/course-java.svg',
    short: 'Build robust web applications with Java, Spring Boot, databases and modern frontend fundamentals.',
    overview: 'Learn to design, build and test full-stack web applications with Java. This instructor-led programme pairs core software engineering principles with guided labs, a practical project and regular code reviews.',
    trainer: 'Rohan Mehta', prerequisites: 'No prior Java experience is required. Comfortable computer use and curiosity about how software works are helpful.',
    outcomes: ['Write object-oriented Java and readable application code', 'Build REST APIs using Spring Boot', 'Model relational data and query it with SQL', 'Connect frontend experiences to backend services', 'Test, document and present a complete web application'],
    modules: [
      { title: 'Programming foundations', lessons: 'Java syntax, variables, control flow, methods, arrays, debugging and Git fundamentals.' },
      { title: 'Object-oriented Java', lessons: 'Classes, interfaces, inheritance, collections, exceptions and clean code practices.' },
      { title: 'Web and data essentials', lessons: 'HTTP, HTML, CSS, JavaScript fundamentals, SQL, relational modelling and JDBC.' },
      { title: 'Spring Boot APIs', lessons: 'Dependency injection, REST design, validation, service layers and API testing.' },
      { title: 'Full-stack project', lessons: 'Build and present a practical application with a documented API and database design.' }
    ],
    faqs: [
      { q: 'Do I need prior programming experience?', a: 'No. The programme starts with the fundamentals, then builds gradually through guided practice.' },
      { q: 'How are classes delivered?', a: 'Choose a scheduled online cohort or an in-person classroom batch, subject to availability.' },
      { q: 'Will I work on a project?', a: 'Yes. The sample curriculum includes a guided full-stack project. Exact cohort deliverables may vary.' }
    ]
  },
  {
    id: 'python-full-stack', title: 'Python Full Stack Development', category: 'Development', level: 'Beginner-friendly',
    duration: '5 months', mode: ['Online', 'Classroom'], fee: '₹42,000', icon: 'PY', image: '/assets/images/course-python.svg',
    short: 'Go from Python foundations to APIs and polished, data-backed web application projects.',
    overview: 'Explore a practical full-stack path using Python. Build programming confidence, develop web APIs and connect your work to a relational database, with project time built into the learning plan.',
    trainer: 'Meera Nair', prerequisites: 'No professional programming experience is required.',
    outcomes: ['Use Python data structures, functions and modules', 'Build server-rendered applications and REST APIs', 'Work with SQL databases and application data', 'Test, document and debug a software project'],
    modules: [
      { title: 'Python foundations', lessons: 'Syntax, collections, functions, modules, errors and test-driven problem solving.' },
      { title: 'Web foundations', lessons: 'HTML, CSS, JavaScript, the browser, HTTP and accessible page patterns.' },
      { title: 'Application development', lessons: 'Routing, templates, forms, REST APIs and structured backend code.' },
      { title: 'Data and delivery', lessons: 'SQL, application integration, testing, Git workflows and project showcase.' }
    ],
    faqs: [
      { q: 'Is this suitable for new developers?', a: 'Yes. The example programme starts with Python basics and introduces web concepts step by step.' },
      { q: 'What should I bring?', a: 'A laptop and a willingness to practise. Setup instructions are provided before a cohort begins.' }
    ]
  },
  {
    id: 'data-science', title: 'Data Science & Analytics', category: 'Data & AI', level: 'Intermediate',
    duration: '5 months', mode: ['Online', 'Classroom'], fee: '₹46,000', icon: 'DS', image: '/assets/images/course-data.svg',
    short: 'Turn raw datasets into useful analysis with Python, statistics, visualisation and machine learning.',
    overview: 'Build a sound data-science workflow, from asking precise questions and preparing data to communicating analysis. Guided notebooks and portfolio exercises form the core of this sample programme.',
    trainer: 'Arjun Rao', prerequisites: 'Basic numeracy and some exposure to spreadsheets or programming are recommended.',
    outcomes: ['Prepare and explore datasets with Python', 'Explain core statistical concepts and model evaluation', 'Create clear data visualisations', 'Communicate findings and model limitations responsibly'],
    modules: [
      { title: 'Python for analysis', lessons: 'Jupyter, NumPy, pandas, cleaning data and repeatable notebooks.' },
      { title: 'Statistics and exploration', lessons: 'Distributions, sampling, descriptive analysis, uncertainty and data quality.' },
      { title: 'Visual storytelling', lessons: 'Chart selection, Matplotlib, Seaborn and analytical communication.' },
      { title: 'Machine learning essentials', lessons: 'Feature preparation, baseline models, evaluation and ethical limitations.' }
    ],
    faqs: [
      { q: 'Do I need advanced mathematics?', a: 'You need comfort with basic numeracy. Important statistical ideas are explained as they are used.' },
      { q: 'Is machine learning included?', a: 'Introductory supervised learning and evaluation are included; the focus remains on sound workflows.' }
    ]
  },
  {
    id: 'software-testing', title: 'Software Testing & Automation', category: 'Quality Engineering', level: 'Beginner-friendly',
    duration: '4 months', mode: ['Online', 'Classroom'], fee: '₹36,000', icon: 'QA', image: '/assets/images/course-testing.svg',
    short: 'Develop a quality mindset through test design, web testing, API checks and automation fundamentals.',
    overview: 'Learn to uncover risks early and communicate software behaviour clearly. Practise writing useful test cases, inspecting web applications, checking APIs and introducing browser automation.',
    trainer: 'Kavya Iyer', prerequisites: 'No testing experience is required. Basic web browsing and computer skills are enough to begin.',
    outcomes: ['Design clear, risk-based test cases', 'Use browser developer tools to investigate behaviour', 'Test REST API requests and responses', 'Understand automation strategy and maintainable checks'],
    modules: [
      { title: 'Testing foundations', lessons: 'Quality principles, test levels, defects, risk and concise test reporting.' },
      { title: 'Web application testing', lessons: 'Browser behaviour, forms, accessibility basics, responsive states and exploratory testing.' },
      { title: 'API and data checks', lessons: 'HTTP methods, status codes, JSON payloads, REST API testing and SQL checks.' },
      { title: 'Automation introduction', lessons: 'Automation trade-offs, browser test patterns, selectors and maintainable suites.' }
    ],
    faqs: [
      { q: 'Is coding required from day one?', a: 'The course builds testing foundations first, then introduces approachable automation concepts.' },
      { q: 'Will I learn API testing?', a: 'Yes. A sample module covers HTTP, REST endpoints, JSON and clear API test cases.' }
    ]
  },
  {
    id: 'aws-cloud', title: 'AWS Cloud Computing', category: 'Cloud & Infrastructure', level: 'Intermediate',
    duration: '3 months', mode: ['Online', 'Classroom'], fee: '₹34,000', icon: 'AWS', image: '/assets/images/course-cloud.svg',
    short: 'Understand cloud architecture, core AWS services, identity, networking and deployment concepts.',
    overview: 'Build a practical mental model for cloud systems and learn how common AWS services fit together. Hands-on activities use controlled learning environments and reinforce security-aware design.',
    trainer: 'Sanjay Kulkarni', prerequisites: 'General IT familiarity is useful. Cloud experience is not required for this introductory pathway.',
    outcomes: ['Explain core cloud computing and shared-responsibility concepts', 'Describe common compute, storage and network services', 'Use identity and access patterns thoughtfully', 'Compare resilient and cost-aware architecture choices'],
    modules: [
      { title: 'Cloud fundamentals', lessons: 'Cloud models, regions, availability, shared responsibility and account basics.' },
      { title: 'Core AWS services', lessons: 'Compute, object storage, managed databases and service selection.' },
      { title: 'Networking and identity', lessons: 'Virtual networks, access roles, policies, least privilege and secure defaults.' },
      { title: 'Architecture in practice', lessons: 'Monitoring, resilience, cost awareness and a guided deployment exercise.' }
    ],
    faqs: [
      { q: 'Is this an AWS certification?', a: 'No. It is an educational training programme and does not award or guarantee an AWS certification.' },
      { q: 'Are cloud labs included?', a: 'Guided lab activities are part of the sample plan; exact access and any associated costs should be confirmed before enrolment.' }
    ]
  },
  {
    id: 'devops-engineering', title: 'DevOps Engineering', category: 'Cloud & Infrastructure', level: 'Intermediate',
    duration: '4 months', mode: ['Online', 'Classroom'], fee: '₹39,000', icon: 'DO', image: '/assets/images/course-devops.svg',
    short: 'Explore Linux, version control, containers, CI/CD and monitoring through practical workflows.',
    overview: 'Understand the collaboration and automation practices that help teams deliver software reliably. Start with essential command-line skills and progressively connect build, release and operational concepts.',
    trainer: 'Sanjay Kulkarni', prerequisites: 'Basic command-line and software-development familiarity are recommended.',
    outcomes: ['Navigate Linux and version-control workflows', 'Explain containers and image-based delivery', 'Design a basic CI/CD pipeline', 'Identify monitoring, reliability and release risks'],
    modules: [
      { title: 'Linux and Git workflows', lessons: 'Shell fundamentals, permissions, Git branching and collaborative changes.' },
      { title: 'Containers', lessons: 'Images, containers, configuration, registries and safe local workflows.' },
      { title: 'CI/CD fundamentals', lessons: 'Build automation, checks, release stages, artifacts and deployment strategies.' },
      { title: 'Operate responsibly', lessons: 'Observability, secrets management concepts, rollback and reliability practices.' }
    ],
    faqs: [
      { q: 'Should I have coding experience?', a: 'Some development or systems familiarity is useful. Contact the academy to check the right starting point.' },
      { q: 'Does this cover every DevOps tool?', a: 'No. It introduces transferable workflows; specific tools may vary across cohorts and projects.' }
    ]
  }
];
