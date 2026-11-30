window.NEXTGEN_BLOGS = [
  {
    id: 'start-software-portfolio', title: 'Your first software portfolio: start smaller than you think', category: 'Career Growth',
    date: '2026-11-12', author: 'NextGen Learning Team', image: '/assets/images/blog-portfolio.svg', readTime: '6 min read',
    excerpt: 'A useful portfolio is less about building something enormous and more about showing how you think, learn and improve.',
    paragraphs: [
      'Starting a portfolio can feel like a big assignment. The best first project is usually small enough to finish and specific enough to explain. A study planner, a tidy data notebook or a simple API-backed directory can all show useful engineering habits.',
      'Write down the problem before choosing the tools. Sketch a few user journeys, list the smallest useful feature set and keep a note of your decisions. This makes your README more meaningful and gives you a clear way to talk through the work.',
      'Then build one complete slice. Include sensible input validation, clear feedback, a little testing and a screenshot. Finishing a focused project teaches more than leaving a collection of half-built features behind.',
      'Finally, reflect on what you would change with more time. Thoughtful trade-offs and clear communication are important parts of engineering. Your portfolio should show the learning process, not only a polished result.'
    ]
  },
  {
    id: 'api-testing-basics', title: 'A friendly introduction to testing a REST API', category: 'Software Testing',
    date: '2026-10-28', author: 'Kavya Iyer', image: '/assets/images/course-testing.svg', readTime: '5 min read',
    excerpt: 'A straightforward checklist for checking API behaviour, useful responses and important edge cases.',
    paragraphs: [
      'An API test begins with a question: what should this request do for a valid user, and how should it respond when the input is missing or incorrect?',
      'Check the essentials first: the HTTP method, the status code, the response shape and the data types. Verify both a normal request and a small set of realistic edge cases.',
      'Good tests are independent and repeatable. Use safe test data, avoid depending on request order, and do not assume that a success-shaped response proves the underlying operation actually happened.',
      'Record the expected result in plain language. Clear tests help teams collaborate and make it easier to understand a regression when behaviour changes.'
    ]
  },
  {
    id: 'cloud-learning-path', title: 'A practical path to learning cloud fundamentals', category: 'Cloud & Infrastructure',
    date: '2026-10-04', author: 'Sanjay Kulkarni', image: '/assets/images/course-cloud.svg', readTime: '7 min read',
    excerpt: 'Learn core cloud concepts by connecting services to the problems they solve, not by memorising product names.',
    paragraphs: [
      'Cloud learning is easier when you begin with the underlying ideas: shared responsibility, network boundaries, identity, durability and cost. Those principles travel with you across providers.',
      'Next, practise with a small architecture. Decide what should be public, who needs permission, where application data lives, and what you would monitor if something stopped working.',
      'Prefer short, controlled exercises with clear cleanup steps. Learning environments should be secure and budget-aware; check resource settings before creating anything.',
      'Keep a short architecture note alongside your practice. Explaining why you chose a service is a stronger foundation than memorising a long list of console options.'
    ]
  },
  {
    id: 'data-cleaning-first', title: 'Why careful data preparation belongs before modelling', category: 'Data & AI',
    date: '2026-09-16', author: 'Arjun Rao', image: '/assets/images/course-data.svg', readTime: '6 min read',
    excerpt: 'Thoughtful data checks help analysts avoid confident conclusions built on messy assumptions.',
    paragraphs: [
      'A model cannot correct unclear questions or inconsistent inputs. Before choosing an algorithm, understand where the data came from and what each row represents.',
      'Look for missing values, duplicated records, unexpected categories and impossible ranges. Document how you handle each issue and consider how those decisions might affect the results.',
      'Keep evaluation separate from preparation choices that would reveal information about the test set. Simple baselines and honest validation often provide more useful insight than a complicated model.',
      'A careful workflow makes analysis more reproducible and helps you communicate limitations to the people who will use your findings.'
    ]
  }
];
