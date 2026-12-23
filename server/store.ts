import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  ActivityLog,
  Exam,
  ExamResult,
  Question,
  QuestionPaper,
  Student,
  Subject,
  Teacher,
} from '../src/types.ts';
import { calculateGrade, calculatePassStatus } from '../src/types.ts';
import { hashPassword, type StoredUser } from './auth.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function filePath(name: string): string {
  const safeName = path.basename(name);
  const resolved = path.resolve(DATA_DIR, safeName);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid data file path');
  }
  return resolved;
}

function readJson<T>(name: string, fallback: () => T): T {
  ensureDataDir();
  const fp = filePath(name);
  if (!fs.existsSync(fp)) {
    const initial = fallback();
    writeJson(name, initial);
    return initial;
  }
  try {
    return JSON.parse(fs.readFileSync(fp, 'utf8')) as T;
  } catch {
    const initial = fallback();
    writeJson(name, initial);
    return initial;
  }
}

function writeJson<T>(name: string, data: T): void {
  ensureDataDir();
  const fp = filePath(name);
  const tmp = `${fp}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, fp);
}

export function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function seedUsers(): StoredUser[] {
  const adminPw = hashPassword('Admin@2026');
  const teacherPw = hashPassword('Teacher@2026');
  const studentPw = hashPassword('Student@2026');

  return [
    {
      id: 'USR-ADMIN-01',
      email: 'admin@dataalcott.edu',
      name: 'Dr. Ananya Krishnan',
      role: 'admin',
      department: 'Controller of Examinations',
      avatarUrl: '/src/assets/images/avatar_admin_director_1798033996676.jpg',
      passwordHash: adminPw.hash,
      passwordSalt: adminPw.salt,
    },
    {
      id: 'USR-TCH-01',
      email: 'teacher@dataalcott.edu',
      name: 'Prof. Elena Vance',
      role: 'teacher',
      department: 'Computer Science',
      teacherId: 'TCH-101',
      avatarUrl: '/src/assets/images/avatar_faculty_teacher_1798033996228.jpg',
      passwordHash: teacherPw.hash,
      passwordSalt: teacherPw.salt,
    },
    {
      id: 'USR-STU-01',
      email: 'student@dataalcott.edu',
      name: 'Suriya Raj Priyan V',
      role: 'student',
      department: 'AI & Data Science',
      studentId: 'DAS017656',
      avatarUrl: '/src/assets/images/avatar_university_student_1798033999454.jpg',
      passwordHash: studentPw.hash,
      passwordSalt: studentPw.salt,
    },
  ];
}

function seedTeachers(): Teacher[] {
  return [
    {
      id: 'TCH-101',
      name: 'Prof. Elena Vance',
      email: 'teacher@dataalcott.edu',
      department: 'Computer Science',
      designation: 'Associate Professor',
      specialization: 'Machine Learning & NLP',
      phone: '+91 98401 11220',
    },
    {
      id: 'TCH-102',
      name: 'Dr. Rajesh Nair',
      email: 'rajesh.nair@dataalcott.edu',
      department: 'AI & Data Science',
      designation: 'Professor & HOD',
      specialization: 'Deep Learning & Computer Vision',
      phone: '+91 98401 22331',
    },
    {
      id: 'TCH-103',
      name: 'Ms. Kavitha Subramanian',
      email: 'kavitha.s@dataalcott.edu',
      department: 'Information Technology',
      designation: 'Assistant Professor',
      specialization: 'Database Systems & Cloud Computing',
      phone: '+91 98401 33442',
    },
    {
      id: 'TCH-104',
      name: 'Dr. Marcus Chen',
      email: 'marcus.chen@dataalcott.edu',
      department: 'Computer Science',
      designation: 'Professor',
      specialization: 'Algorithms & Software Architecture',
      phone: '+91 98401 44553',
    },
  ];
}

function seedSubjects(): Subject[] {
  return [
    {
      id: 'SUB-1',
      code: 'AI302',
      name: 'Machine Learning Fundamentals',
      department: 'AI & Data Science',
      semester: 5,
      credits: 4,
      teacherId: 'TCH-101',
    },
    {
      id: 'SUB-2',
      code: 'CS301',
      name: 'Data Structures & Algorithms',
      department: 'Computer Science',
      semester: 5,
      credits: 4,
      teacherId: 'TCH-104',
    },
    {
      id: 'SUB-3',
      code: 'DS303',
      name: 'Database Management Systems',
      department: 'AI & Data Science',
      semester: 5,
      credits: 3,
      teacherId: 'TCH-103',
    },
    {
      id: 'SUB-4',
      code: 'CS304',
      name: 'Natural Language Processing',
      department: 'AI & Data Science',
      semester: 5,
      credits: 4,
      teacherId: 'TCH-101',
    },
    {
      id: 'SUB-5',
      code: 'SE305',
      name: 'Software Engineering',
      department: 'Computer Science',
      semester: 5,
      credits: 3,
      teacherId: 'TCH-104',
    },
  ];
}

function seedStudents(): Student[] {
  return [
    { id: 'DAS017656', fullName: 'Suriya Raj Priyan V', department: 'AI & Data Science', semester: 5, section: 'A', email: 'student@dataalcott.edu', phone: '+91 97890 10001', seatNumber: 'A-101' },
    { id: 'DAS017657', fullName: 'Meera Sundaram', department: 'AI & Data Science', semester: 5, section: 'A', email: 'meera.s@dataalcott.edu', phone: '+91 97890 10002', seatNumber: 'A-102' },
    { id: 'DAS017658', fullName: 'Aarav Sharma', department: 'AI & Data Science', semester: 5, section: 'A', email: 'aarav.sharma@dataalcott.edu', phone: '+91 97890 10003', seatNumber: 'A-103' },
    { id: 'DAS017659', fullName: 'Divya Bharathi R', department: 'AI & Data Science', semester: 5, section: 'A', email: 'divya.r@dataalcott.edu', phone: '+91 97890 10004', seatNumber: 'A-104' },
    { id: 'DAS017660', fullName: 'Rohan Deshmukh', department: 'AI & Data Science', semester: 5, section: 'B', email: 'rohan.d@dataalcott.edu', phone: '+91 97890 10005', seatNumber: 'B-201' },
    { id: 'DAS017661', fullName: 'Nandini Iyer', department: 'AI & Data Science', semester: 5, section: 'B', email: 'nandini.i@dataalcott.edu', phone: '+91 97890 10006', seatNumber: 'B-202' },
    { id: 'DAS017662', fullName: 'Vikramaditya Menon', department: 'Computer Science', semester: 5, section: 'A', email: 'vikram.m@dataalcott.edu', phone: '+91 97890 10007', seatNumber: 'C-301' },
    { id: 'DAS017663', fullName: 'Priya Dharshini K', department: 'Computer Science', semester: 5, section: 'A', email: 'priya.k@dataalcott.edu', phone: '+91 97890 10008', seatNumber: 'C-302' },
    { id: 'DAS017664', fullName: 'Karthik Rajendran', department: 'Computer Science', semester: 5, section: 'A', email: 'karthik.r@dataalcott.edu', phone: '+91 97890 10009', seatNumber: 'C-303' },
    { id: 'DAS017665', fullName: 'Anjali Verma', department: 'AI & Data Science', semester: 5, section: 'A', email: 'anjali.v@dataalcott.edu', phone: '+91 97890 10010', seatNumber: 'A-105' },
    { id: 'DAS017666', fullName: 'Siddharth Bose', department: 'Computer Science', semester: 5, section: 'B', email: 'siddharth.b@dataalcott.edu', phone: '+91 97890 10011', seatNumber: 'D-401' },
    { id: 'DAS017667', fullName: 'Harini Narayanan', department: 'AI & Data Science', semester: 5, section: 'B', email: 'harini.n@dataalcott.edu', phone: '+91 97890 10012', seatNumber: 'B-203' },
  ];
}

function seedExams(): Exam[] {
  return [
    {
      id: 'EXM-201',
      title: 'ML Mid-Semester Assessment',
      subjectCode: 'AI302',
      subjectName: 'Machine Learning Fundamentals',
      department: 'AI & Data Science',
      semester: 5,
      section: 'All',
      date: '2026-11-10',
      startTime: '09:30',
      endTime: '11:30',
      durationMinutes: 120,
      room: 'Hall A-101',
      maxMarks: 100,
      status: 'Completed',
    },
    {
      id: 'EXM-202',
      title: 'DSA Mid-Semester Examination',
      subjectCode: 'CS301',
      subjectName: 'Data Structures & Algorithms',
      department: 'Computer Science',
      semester: 5,
      section: 'All',
      date: '2026-11-18',
      startTime: '09:30',
      endTime: '12:00',
      durationMinutes: 150,
      room: 'Hall B-204',
      maxMarks: 100,
      status: 'Completed',
    },
    {
      id: 'EXM-203',
      title: 'DBMS Theory Evaluation',
      subjectCode: 'DS303',
      subjectName: 'Database Management Systems',
      department: 'AI & Data Science',
      semester: 5,
      section: 'All',
      date: '2026-12-02',
      startTime: '14:00',
      endTime: '16:00',
      durationMinutes: 120,
      room: 'Hall A-101',
      maxMarks: 100,
      status: 'Completed',
    },
    {
      id: 'EXM-204',
      title: 'NLP Semester Final Exam',
      subjectCode: 'CS304',
      subjectName: 'Natural Language Processing',
      department: 'AI & Data Science',
      semester: 5,
      section: 'All',
      date: '2027-01-08',
      startTime: '09:30',
      endTime: '12:30',
      durationMinutes: 180,
      room: 'Auditorium Hall 1',
      maxMarks: 100,
      status: 'Scheduled',
    },
    {
      id: 'EXM-205',
      title: 'Machine Learning Final Exam',
      subjectCode: 'AI302',
      subjectName: 'Machine Learning Fundamentals',
      department: 'AI & Data Science',
      semester: 5,
      section: 'All',
      date: '2027-01-12',
      startTime: '09:30',
      endTime: '12:30',
      durationMinutes: 180,
      room: 'Hall A-101',
      maxMarks: 100,
      status: 'Scheduled',
    },
    {
      id: 'EXM-206',
      title: 'Software Engineering Final Exam',
      subjectCode: 'SE305',
      subjectName: 'Software Engineering',
      department: 'Computer Science',
      semester: 5,
      section: 'All',
      date: '2027-01-15',
      startTime: '14:00',
      endTime: '17:00',
      durationMinutes: 180,
      room: 'Hall B-204',
      maxMarks: 100,
      status: 'Scheduled',
    },
    {
      id: 'EXM-207',
      title: 'DBMS Comprehensive Practical',
      subjectCode: 'DS303',
      subjectName: 'Database Management Systems',
      department: 'AI & Data Science',
      semester: 5,
      section: 'A',
      date: '2027-01-19',
      startTime: '10:00',
      endTime: '12:00',
      durationMinutes: 120,
      room: 'Lab 302',
      maxMarks: 100,
      status: 'Scheduled',
    },
  ];
}

function seedQuestions(): Question[] {
  const now = '2026-12-01T10:00:00.000Z';
  return [
    // AI302 — Machine Learning
    { id: 'Q-1001', subjectCode: 'AI302', topic: 'Supervised Learning', text: 'Which evaluation metric is most reliable for an imbalanced binary classification dataset where false negatives are costly?', type: 'Multiple Choice', options: ['Overall Accuracy', 'Recall / F1-Score', 'Mean Squared Error', 'R-Squared'], difficulty: 'Easy', marks: 2, correctAnswer: 'Recall / F1-Score', explanation: 'Accuracy can be misleading on imbalanced classes; recall directly tracks missed positive cases.', bloomsLevel: 'Remember', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-1002', subjectCode: 'AI302', topic: 'Supervised Learning', text: 'Regularization (L1 or L2) increases model variance to prevent underfitting on small datasets.', type: 'True / False', options: ['True', 'False'], difficulty: 'Easy', marks: 2, correctAnswer: 'False', explanation: 'Regularization reduces variance (penalizes large weights) to mitigate overfitting.', bloomsLevel: 'Understand', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-1003', subjectCode: 'AI302', topic: 'Model Evaluation', text: 'Define the bias-variance tradeoff and explain how cross-validation helps diagnose high variance.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'Bias is error from overly simplistic assumptions; variance is sensitivity to training noise. K-fold cross-validation compares training and validation error across folds to spot overfitting.', explanation: 'Balanced models minimize total expected generalization error.', bloomsLevel: 'Understand', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-1004', subjectCode: 'AI302', topic: 'Neural Networks', text: 'Explain why vanishing gradients occur in deep sigmoid networks and describe two architectural remedies.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'Sigmoid derivatives peak at 0.25, causing gradients to shrink exponentially during backpropagation. Remedies include ReLU activations, residual skip connections, and batch normalization.', explanation: 'ReLU maintains unit gradient for positive inputs, stabilizing deep gradient flow.', bloomsLevel: 'Understand', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-1005', subjectCode: 'AI302', topic: 'Decision Trees', text: 'Calculate the Gini impurity for a node containing 6 positive samples and 4 negative samples.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'Gini = 1 - (0.6^2 + 0.4^2) = 1 - (0.36 + 0.16) = 0.48.', explanation: 'Gini impurity measures the probability of misclassifying a randomly chosen element.', bloomsLevel: 'Apply', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-1006', subjectCode: 'AI302', topic: 'Optimization', text: 'Compare Batch Gradient Descent, Stochastic Gradient Descent, and Mini-Batch Gradient Descent in terms of convergence stability and memory usage.', type: 'Long Answer', difficulty: 'Hard', marks: 10, correctAnswer: 'Batch GD uses all samples for stable but slow updates; SGD updates per sample with noisy paths and low memory; Mini-Batch balances vectorized GPU efficiency with moderate noise.', explanation: 'Mini-batch size is a key hyperparameter influencing generalization and throughput.', bloomsLevel: 'Analyze', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-1007', subjectCode: 'AI302', topic: 'Unsupervised Learning', text: 'Which algorithm groups data points by iteratively assigning them to the nearest centroid and recomputing cluster means?', type: 'Multiple Choice', options: ['K-Means Clustering', 'Principal Component Analysis', 'Logistic Regression', 'Naive Bayes'], difficulty: 'Easy', marks: 2, correctAnswer: 'K-Means Clustering', explanation: 'K-Means alternates assignment and centroid-update steps to minimize within-cluster variance.', bloomsLevel: 'Remember', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-1008', subjectCode: 'AI302', topic: 'Supervised Learning', text: 'Design a complete machine learning pipeline to predict student dropout risk while addressing class imbalance and data leakage.', type: 'Long Answer', difficulty: 'Hard', marks: 10, correctAnswer: 'Split chronologically before scaling/imputation, perform feature engineering using pre-cutoff records, apply stratified CV, handle imbalance with class weights or SMOTE inside folds only, evaluate via PR-AUC and recall, and monitor drift post-deployment.', explanation: 'Preventing leakage requires fitting all transformers strictly on training folds.', bloomsLevel: 'Create', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-1009', subjectCode: 'AI302', topic: 'Model Evaluation', text: 'Random Forests reduce overfitting primarily by training shallow trees sequentially on residual errors.', type: 'True / False', options: ['True', 'False'], difficulty: 'Easy', marks: 2, correctAnswer: 'False', explanation: 'That describes Gradient Boosting. Random Forests use bagging (parallel bootstrap trees + feature subsampling).', bloomsLevel: 'Remember', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-1010', subjectCode: 'AI302', topic: 'Neural Networks', text: 'Analyze how dropout regularization behaves differently during training versus inference.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'During training, random activations are zeroed with probability p and remaining weights/outputs are scaled (inverted dropout). During inference, all neurons stay active with no dropping.', explanation: 'Inverted dropout keeps expected activation magnitudes consistent.', bloomsLevel: 'Analyze', source: 'bank', reviewed: true, createdAt: now },

    // CS301 — Data Structures & Algorithms
    { id: 'Q-2001', subjectCode: 'CS301', topic: 'Sorting', text: 'What is the worst-case time complexity of Merge Sort on an array of n elements?', type: 'Multiple Choice', options: ['O(n)', 'O(n log n)', 'O(n^2)', 'O(log n)'], difficulty: 'Easy', marks: 2, correctAnswer: 'O(n log n)', explanation: 'Merge Sort consistently divides the array in half and merges linearly at each level.', bloomsLevel: 'Remember', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-2002', subjectCode: 'CS301', topic: 'Trees', text: 'An in-order traversal of a valid Binary Search Tree always visits keys in non-decreasing sorted order.', type: 'True / False', options: ['True', 'False'], difficulty: 'Easy', marks: 2, correctAnswer: 'True', explanation: 'BST property guarantees left <= node <= right recursively.', bloomsLevel: 'Understand', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-2003', subjectCode: 'CS301', topic: 'Graphs', text: 'Differentiate between Breadth-First Search and Depth-First Search in terms of auxiliary data structures and shortest-path guarantees.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'BFS uses a queue and finds shortest paths in unweighted graphs; DFS uses a stack/recursion and explores deeply before backtracking, useful for cycle detection and topological sorting.', explanation: 'Both run in O(V + E) using adjacency lists.', bloomsLevel: 'Analyze', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-2004', subjectCode: 'CS301', topic: 'Dynamic Programming', text: 'Explain the two essential properties required for a problem to be solved using Dynamic Programming.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'Optimal substructure (optimal solution composed of optimal sub-solutions) and overlapping subproblems (same subproblems solved repeatedly, enabling memoization/tabulation).', explanation: 'Without overlapping subproblems, plain divide-and-conquer suffices.', bloomsLevel: 'Understand', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-2005', subjectCode: 'CS301', topic: 'Hashing', text: 'Compare separate chaining and open addressing (linear probing) for hash collision resolution.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'Separate chaining stores linked lists/buckets at each index and degrades gracefully beyond load factor 1; open addressing probes alternative slots in-place offering better cache locality but suffers from primary clustering.', explanation: 'Dynamic resizing keeps average lookup O(1).', bloomsLevel: 'Analyze', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-2006', subjectCode: 'CS301', topic: 'Graphs', text: 'Evaluate why Dijkstra\'s algorithm fails on graphs containing negative edge weights and propose an appropriate alternative.', type: 'Long Answer', difficulty: 'Hard', marks: 10, correctAnswer: 'Dijkstra greedily finalizes the closest unvisited node assuming future edges cannot decrease distance. Negative weights violate that invariant. Bellman-Ford relaxes all edges V-1 times and detects negative cycles in O(VE).', explanation: 'Greedy finality requires non-negative edge monotonicity.', bloomsLevel: 'Evaluate', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-2007', subjectCode: 'CS301', topic: 'Complexity', text: 'Which notation describes an asymptotically tight upper and lower bound on an algorithm\'s growth rate?', type: 'Multiple Choice', options: ['Big-O (O)', 'Big-Omega (Ω)', 'Big-Theta (Θ)', 'Little-o (o)'], difficulty: 'Easy', marks: 2, correctAnswer: 'Big-Theta (Θ)', explanation: 'Θ bounds growth from both above and below up to constant factors.', bloomsLevel: 'Remember', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-2008', subjectCode: 'CS301', topic: 'Dynamic Programming', text: 'Design a bottom-up dynamic programming solution for the 0/1 Knapsack problem and derive its time and space complexity.', type: 'Long Answer', difficulty: 'Hard', marks: 10, correctAnswer: 'Define dp[i][w] as max value using first i items with capacity w. Transition: dp[i][w] = max(dp[i-1][w], val[i] + dp[i-1][w-wt[i]]). Time O(nW), space O(nW) reducible to O(W) iterating w backward.', explanation: 'Reverse capacity iteration prevents reusing the same item twice.', bloomsLevel: 'Create', source: 'bank', reviewed: true, createdAt: now },

    // DS303 — Database Management Systems
    { id: 'Q-3001', subjectCode: 'DS303', topic: 'Normalization', text: 'Which normal form eliminates transitive dependencies of non-key attributes on the primary key?', type: 'Multiple Choice', options: ['1NF', '2NF', '3NF', '4NF'], difficulty: 'Easy', marks: 2, correctAnswer: '3NF', explanation: 'Third Normal Form removes non-prime -> non-prime functional dependencies.', bloomsLevel: 'Remember', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-3002', subjectCode: 'DS303', topic: 'Transactions', text: 'The "I" in ACID database transaction properties stands for Indexing.', type: 'True / False', options: ['True', 'False'], difficulty: 'Easy', marks: 2, correctAnswer: 'False', explanation: 'ACID stands for Atomicity, Consistency, Isolation, and Durability.', bloomsLevel: 'Remember', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-3003', subjectCode: 'DS303', topic: 'SQL & Indexing', text: 'Explain how a B+ Tree index accelerates range queries compared to a hash index.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'B+ Trees keep keys sorted in linked leaf nodes, enabling O(log n + k) sequential range scans. Hash indexes scatter keys randomly and only accelerate exact equality lookups.', explanation: 'Leaf-level sibling pointers avoid re-traversing upper levels.', bloomsLevel: 'Understand', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-3004', subjectCode: 'DS303', topic: 'Transactions', text: 'Trace the conditions for conflict serializability and construct a precedence graph test for a concurrent schedule.', type: 'Long Answer', difficulty: 'Hard', marks: 10, correctAnswer: 'Two operations conflict if they belong to different transactions, touch the same data item, and at least one is a write. Add directed edge Ti -> Tj when Ti performs a conflicting op before Tj. The schedule is conflict-serializable iff the graph is acyclic.', explanation: 'Topological sort yields an equivalent serial order.', bloomsLevel: 'Analyze', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-3005', subjectCode: 'DS303', topic: 'Normalization', text: 'Distinguish between Third Normal Form (3NF) and Boyce-Codd Normal Form (BCNF) with a concrete schema example.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'In BCNF, every non-trivial FD X -> Y requires X to be a superkey; 3NF allows Y to be a prime attribute even if X is not a superkey, trading minor redundancy to preserve dependencies.', explanation: 'BCNF is strictly stronger than 3NF.', bloomsLevel: 'Analyze', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-3006', subjectCode: 'DS303', topic: 'ER Modeling', text: 'A weak entity set must always participate partially in its identifying relationship.', type: 'True / False', options: ['True', 'False'], difficulty: 'Easy', marks: 2, correctAnswer: 'False', explanation: 'Weak entities have total participation because they depend on the owner entity for identification.', bloomsLevel: 'Understand', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-3007', subjectCode: 'DS303', topic: 'SQL & Indexing', text: 'Write an SQL query to retrieve the second highest salary in each department without using vendor-specific LIMIT syntax.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'SELECT dept_id, MAX(salary) FROM employees e WHERE salary < (SELECT MAX(salary) FROM employees WHERE dept_id = e.dept_id) GROUP BY dept_id;', explanation: 'Correlated subquery filters out each department\'s maximum before computing the next highest.', bloomsLevel: 'Apply', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-3008', subjectCode: 'DS303', topic: 'Transactions', text: 'Design a recovery strategy using Write-Ahead Logging (WAL) and checkpointing to handle sudden system crashes.', type: 'Long Answer', difficulty: 'Hard', marks: 10, correctAnswer: 'Flush undo/redo log records to stable storage before dirty data pages hit disk. On recovery, scan from the latest checkpoint to REDO committed transactions and UNDO uncommitted active transactions in reverse order.', explanation: 'WAL ensures both Atomicity and Durability without synchronous page writes.', bloomsLevel: 'Create', source: 'bank', reviewed: true, createdAt: now },

    // CS304 — Natural Language Processing
    { id: 'Q-4001', subjectCode: 'CS304', topic: 'Vector Semantics', text: 'In TF-IDF weighting, what does the Inverse Document Frequency (IDF) factor penalize?', type: 'Multiple Choice', options: ['Rare domain-specific words', 'Words appearing in almost every document', 'Longer sentences', 'Punctuation symbols'], difficulty: 'Easy', marks: 2, correctAnswer: 'Words appearing in almost every document', explanation: 'IDF down-weights ubiquitous terms that offer little discriminative signal.', bloomsLevel: 'Remember', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-4002', subjectCode: 'CS304', topic: 'Vector Semantics', text: 'Cosine similarity between two TF-IDF vectors is invariant to document length scaling.', type: 'True / False', options: ['True', 'False'], difficulty: 'Easy', marks: 2, correctAnswer: 'True', explanation: 'Dividing by vector norms measures angle rather than raw magnitude.', bloomsLevel: 'Understand', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-4003', subjectCode: 'CS304', topic: 'Text Preprocessing', text: 'Compare stemming and lemmatization and identify a downstream NLP task where lemmatization is preferred.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'Stemming strips suffixes heuristically and may produce non-words; lemmatization uses vocabulary and POS tags to return valid dictionary lemmas. Question answering and clinical entity linking prefer lemmatization for semantic precision.', explanation: 'Lemmatization trades slight compute overhead for cleaner vocabulary.', bloomsLevel: 'Analyze', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-4004', subjectCode: 'CS304', topic: 'Transformers', text: 'Explain the role of the scaling factor 1/sqrt(d_k) inside scaled dot-product self-attention.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'Large dot products push softmax into near-zero-gradient saturation regions. Dividing by sqrt(d_k) keeps variance near 1 so gradients flow smoothly during backpropagation.', explanation: 'Variance of dot product of two independent unit-variance vectors grows linearly with dimension d_k.', bloomsLevel: 'Understand', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-4005', subjectCode: 'CS304', topic: 'Language Modeling', text: 'Calculate the perplexity intuition and explain why n-gram models require smoothing techniques like Laplace or Kneser-Ney.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'Perplexity measures inverse probability normalized by sequence length (lower is better). Unseen n-grams yield zero probability and infinite perplexity; smoothing redistributes mass from frequent events to unseen combinations.', explanation: 'Kneser-Ney handles continuation probabilities effectively.', bloomsLevel: 'Apply', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-4006', subjectCode: 'CS304', topic: 'Transformers', text: 'Evaluate the architectural advantages of Transformer self-attention over recurrent neural networks (LSTMs) for long-document modeling.', type: 'Long Answer', difficulty: 'Hard', marks: 10, correctAnswer: 'Self-attention processes all tokens in parallel during training, shortens path length between distant dependencies to O(1) vs O(n), and avoids sequential hidden-state bottlenecks; trade-off is O(n^2) attention memory requiring sparse/linear variants for very long contexts.', explanation: 'Parallelizability drove modern foundation-model scaling.', bloomsLevel: 'Evaluate', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-4007', subjectCode: 'CS304', topic: 'Vector Semantics', text: 'Formulate an automated duplicate-question detector for an examination bank using TF-IDF vectors and cosine similarity.', type: 'Long Answer', difficulty: 'Hard', marks: 10, correctAnswer: 'Normalize/tokenize questions, remove stop words, fit TF-IDF matrix across the question corpus, compute pairwise cosine similarity against candidate input, flag items exceeding a calibrated threshold (e.g., 0.72), and surface matches for human reviewer confirmation.', explanation: 'Combining lexical TF-IDF with human review avoids false rejections of nuanced questions.', bloomsLevel: 'Create', source: 'bank', reviewed: true, createdAt: now },

    // SE305 — Software Engineering
    { id: 'Q-5001', subjectCode: 'SE305', topic: 'Design Principles', text: 'Which SOLID principle states that high-level modules should not depend on low-level modules; both should depend on abstractions?', type: 'Multiple Choice', options: ['Single Responsibility', 'Open/Closed', 'Interface Segregation', 'Dependency Inversion'], difficulty: 'Easy', marks: 2, correctAnswer: 'Dependency Inversion', explanation: 'DIP decouples policy layers from concrete implementation details.', bloomsLevel: 'Remember', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-5002', subjectCode: 'SE305', topic: 'Testing', text: 'Regression testing verifies that newly added features have not broken previously working functionality.', type: 'True / False', options: ['True', 'False'], difficulty: 'Easy', marks: 2, correctAnswer: 'True', explanation: 'Automated regression suites safeguard continuous integration.', bloomsLevel: 'Remember', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-5003', subjectCode: 'SE305', topic: 'Architecture', text: 'Compare monolithic and microservices architectures across deployment velocity, fault isolation, and operational complexity.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'Monoliths are simpler to build, test, and deploy initially; microservices improve team autonomy and fault isolation but introduce distributed latency, observability, and data consistency overhead.', explanation: 'Modular monoliths often precede service extraction.', bloomsLevel: 'Analyze', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-5004', subjectCode: 'SE305', topic: 'Testing', text: 'Explain the testing pyramid and justify why unit tests should outnumber end-to-end UI tests.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'Unit tests form the broad base because they execute rapidly, isolate root causes cleanly, and cost little to maintain. Integration tests verify boundaries, while slow brittle E2E tests cover only critical user journeys.', explanation: 'Fast feedback cycles accelerate safe delivery.', bloomsLevel: 'Evaluate', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-5005', subjectCode: 'SE305', topic: 'Requirements', text: 'Distinguish functional requirements from non-functional requirements and provide two measurable examples of each.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'Functional describe behaviors (e.g., generate PDF hall ticket, detect room overlaps). Non-functional specify quality constraints (e.g., 95th percentile API response < 250ms, 99.9% uptime).', explanation: 'Measurable NFRs enable objective acceptance criteria.', bloomsLevel: 'Understand', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-5006', subjectCode: 'SE305', topic: 'Agile & DevOps', text: 'Design a CI/CD pipeline with quality gates, automated security checks, and rollback procedures for an educational SaaS platform.', type: 'Long Answer', difficulty: 'Hard', marks: 10, correctAnswer: 'Stages: pull-request lint/typecheck, unit/integration suite, dependency & static checks, preview deploy, staged production rollout with smoke tests, automated health monitoring, and instant blue/green rollback on SLA breach.', explanation: 'Small reversible deployments minimize institutional exam downtime risk.', bloomsLevel: 'Create', source: 'bank', reviewed: true, createdAt: now },
    { id: 'Q-5007', subjectCode: 'SE305', topic: 'Design Principles', text: 'Analyze how tight coupling between database queries and UI components undermines maintainability.', type: 'Short Answer', difficulty: 'Medium', marks: 5, correctAnswer: 'Tight coupling prevents isolated unit testing, forces schema changes to ripple into presentation code, and complicates reuse across API or batch export layers.', explanation: 'Layered architecture separates concerns cleanly.', bloomsLevel: 'Analyze', source: 'bank', reviewed: true, createdAt: now },
  ];
}

function seedResults(students: Student[]): ExamResult[] {
  const mk = (
    id: string,
    studentId: string,
    examId: string,
    examTitle: string,
    subjectCode: string,
    subjectName: string,
    marks: number,
    date: string,
  ): ExamResult => {
    const student = students.find((s) => s.id === studentId)!;
    const pct = Math.round((marks / 100) * 1000) / 10;
    return {
      id,
      studentId,
      studentName: student.fullName,
      examId,
      examTitle,
      subjectCode,
      subjectName,
      marksObtained: marks,
      maxMarks: 100,
      percentage: pct,
      grade: calculateGrade(pct),
      status: calculatePassStatus(pct),
      evaluatedAt: date,
    };
  };

  const rows: ExamResult[] = [];
  const mlMarks = [88, 92, 76, 84, 61, 79, 85, 72, 68, 91, 44, 58];
  const dsaMarks = [91, 89, 71, 80, 54, 74, 88, 69, 62, 94, 48, 63];
  const dbMarks = [94, 90, 74, 86, 47, 81, 82, 76, 59, 89, 41, 67];

  students.forEach((stu, i) => {
    rows.push(mk(`RES-M${i + 1}`, stu.id, 'EXM-201', 'ML Mid-Semester Assessment', 'AI302', 'Machine Learning Fundamentals', mlMarks[i], '2026-11-12T10:00:00.000Z'));
    rows.push(mk(`RES-D${i + 1}`, stu.id, 'EXM-202', 'DSA Mid-Semester Examination', 'CS301', 'Data Structures & Algorithms', dsaMarks[i], '2026-11-20T10:00:00.000Z'));
    rows.push(mk(`RES-B${i + 1}`, stu.id, 'EXM-203', 'DBMS Theory Evaluation', 'DS303', 'Database Management Systems', dbMarks[i], '2026-12-04T10:00:00.000Z'));
  });

  return rows;
}

function seedPapers(questions: Question[]): QuestionPaper[] {
  const mlQs = questions.filter((q) => q.subjectCode === 'AI302').slice(0, 6);
  const actual = mlQs.reduce((s, q) => s + q.marks, 0);
  return [
    {
      id: 'PPR-301',
      title: 'Machine Learning Fundamentals — Practice Set A',
      subjectCode: 'AI302',
      subjectName: 'Machine Learning Fundamentals',
      department: 'AI & Data Science',
      semester: 5,
      totalMarks: actual,
      actualMarks: actual,
      durationMinutes: 120,
      distribution: { easy: 30, medium: 50, hard: 20 },
      instructions: 'Answer all questions cleanly. State assumptions explicitly for numerical and design problems.',
      questions: mlQs,
      createdBy: 'Prof. Elena Vance',
      createdAt: '2026-12-10T09:30:00.000Z',
      status: 'Approved',
    },
  ];
}

function seedActivities(): ActivityLog[] {
  return [
    { id: 'ACT-1', action: 'Published DBMS Theory Evaluation results for 12 students', category: 'result', actor: 'Dr. Ananya Krishnan', timestamp: '2026-12-19T14:20:00.000Z' },
    { id: 'ACT-2', action: 'Generated balanced question paper "Machine Learning Fundamentals — Practice Set A"', category: 'paper', actor: 'Prof. Elena Vance', timestamp: '2026-12-18T11:05:00.000Z' },
    { id: 'ACT-3', action: 'Scheduled NLP Semester Final Exam in Auditorium Hall 1', category: 'exam', actor: 'Dr. Ananya Krishnan', timestamp: '2026-12-15T16:40:00.000Z' },
    { id: 'ACT-4', action: 'Added 7 NLP and Transformer questions to Question Bank', category: 'question', actor: 'Prof. Elena Vance', timestamp: '2026-12-12T09:15:00.000Z' },
    { id: 'ACT-5', action: 'Verified semester hall tickets and room allocations for Section A & B', category: 'student', actor: 'Dr. Ananya Krishnan', timestamp: '2026-12-10T13:30:00.000Z' },
  ];
}

export class JsonStore {
  users: StoredUser[];
  teachers: Teacher[];
  subjects: Subject[];
  students: Student[];
  exams: Exam[];
  questions: Question[];
  results: ExamResult[];
  papers: QuestionPaper[];
  activities: ActivityLog[];

  constructor() {
    this.users = readJson('users.json', seedUsers);
    this.teachers = readJson('teachers.json', seedTeachers);
    this.subjects = readJson('subjects.json', seedSubjects);
    this.students = readJson('students.json', seedStudents);
    this.exams = readJson('exams.json', seedExams);
    this.questions = readJson('questions.json', seedQuestions);
    this.results = readJson('results.json', () => seedResults(this.students));
    this.papers = readJson('papers.json', () => seedPapers(this.questions));
    this.activities = readJson('activities.json', seedActivities);
  }

  saveUsers() { writeJson('users.json', this.users); }
  saveTeachers() { writeJson('teachers.json', this.teachers); }
  saveSubjects() { writeJson('subjects.json', this.subjects); }
  saveStudents() { writeJson('students.json', this.students); }
  saveExams() { writeJson('exams.json', this.exams); }
  saveQuestions() { writeJson('questions.json', this.questions); }
  saveResults() { writeJson('results.json', this.results); }
  savePapers() { writeJson('papers.json', this.papers); }
  saveActivities() { writeJson('activities.json', this.activities); }

  logActivity(action: string, category: ActivityLog['category'], actor: string) {
    this.activities.unshift({
      id: makeId('ACT'),
      action,
      category,
      actor,
      timestamp: new Date().toISOString(),
    });
    if (this.activities.length > 40) {
      this.activities = this.activities.slice(0, 40);
    }
    this.saveActivities();
  }
}

export const store = new JsonStore();
