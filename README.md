# AI Chatbot Assistant — Category-Based Intelligent Assistant

An AI-powered chatbot application that allows users to interact with specialized virtual assistants for healthcare, finance, education, technology, and general-purpose queries. The application aims to provide relevant responses through category-based interactions, secure authentication, and persistent conversation history.

---

## 1. Introduction

Artificial Intelligence (AI) is transforming the way people access information, learn new concepts, and solve everyday problems. AI-powered chatbots provide a conversational interface through which users can ask questions and receive responses without navigating multiple websites or resources.

The **AI Chatbot Assistant** is a full-stack web application designed to provide users with a centralized platform for interacting with AI assistants across different domains.

After registering or logging in, users can access a dashboard containing different chatbot categories. Each category is intended to handle questions relevant to its specific domain. For example, the Healthcare Bot focuses on general health education, while the Education Bot assists with academic concepts and learning.

The application uses a modern web frontend, a backend API, PostgreSQL for persistent data storage, JWT-based authentication, and an AI provider for response generation.

The project also emphasizes appropriate error handling, user privacy, conversation management, and category-specific response boundaries.

### Project Objectives

- Develop a responsive and user-friendly AI chatbot application.
- Implement secure user registration and login.
- Organize AI assistance into multiple specialized categories.
- Generate relevant responses using an AI model.
- Store conversations and messages in a relational database.
- Provide meaningful error messages for failed requests and unsupported questions.
- Explore real-time communication and response streaming.
- Provide a foundation for future administration and usage analytics.

---

## 2. Research of the Project

### 2.1 Problem Statement

Traditional information searching often requires users to visit several websites, compare information, and determine which sources are relevant to their questions.

A general-purpose chatbot can simplify this process, but it may also produce answers outside the intended domain of a specialized assistant. Additionally, a chatbot without authentication or persistent storage may not provide personalized access to previous conversations.

Therefore, this project explores a category-based AI chatbot that organizes interactions by domain and combines conversational AI with user authentication and database persistence.

### 2.2 Existing System

In a basic chatbot system:

- Users submit questions through a chat interface.
- The backend sends prompts to an AI service.
- The AI service generates a response.
- The application displays the response to the user.

However, a basic implementation may have limitations such as:
- No specialized chatbot categories.
- Limited conversation history.
- Insufficient access control.
- Generic error messages when AI requests fail.
- No reliable enforcement of domain boundaries.

### 2.3 Proposed System

The proposed application extends the basic chatbot concept through the following features:

- **User authentication:** Access to personal conversations is restricted to authenticated users.
- **Category-based assistants:** Separate interfaces for healthcare, finance, education, technology, and general questions.
- **AI integration:** The backend communicates with the configured AI provider.
- **Conversation persistence:** PostgreSQL stores user accounts, conversations, and messages.
- **Scope validation:** The backend checks whether a question is appropriate for the selected category and can return an out-of-scope message.
- **Error handling:** The application handles authentication failures, database errors, network issues, and AI provider failures.
- **Real-time communication:** Socket.IO can support instant message events, while streaming can progressively display AI responses when implemented.
- **Administration:** An optional admin dashboard can provide usage statistics, user management, and AI request monitoring.

### 2.4 Research Methodology

The project follows a practical, implementation-oriented development approach:

1. Identify common chatbot requirements and user workflows.
2. Research frontend, backend, authentication, database, and AI integration technologies.
3. Design the database entities and API architecture.
4. Develop the user interface and backend services.
5. Integrate the AI provider and define category-specific instructions.
6. Test authentication, message handling, data persistence, and error scenarios.
7. Evaluate usability, security, and opportunities for future improvements.

### 2.5 Expected Benefits

- Simplifies access to domain-specific information.
- Provides a consistent conversational interface.
- Maintains conversation history for future reference.
- Separates user-facing functionality from backend AI processing.
- Demonstrates practical full-stack development and AI integration skills.

**Research limitation:** Category filtering does not guarantee that every AI response is correct or that every unrelated question will be identified. The application should combine backend validation with suitable classification and testing, and should communicate the limitations of AI-generated information.

---

## 3. Technology Stack

| Technology | Purpose | Reason for Selection |
|---|---|---|
| Next.js | Frontend framework | Supports React-based application development and routing. |
| React | User interface | Enables reusable components and interactive chat interfaces. |
| TypeScript | Frontend programming | Provides static type checking and improves maintainability. |
| Tailwind CSS | Styling | Enables responsive layouts and consistent UI design. |
| Node.js | Backend runtime | Runs JavaScript on the server. |
| Express.js | Backend framework | Provides API routing and middleware support. |
| PostgreSQL | Database | Stores users, conversations, messages, and related application data. |
| pgAdmin | Database administration | Helps create, inspect, and manage PostgreSQL databases. |
| JWT | Authentication | Supports token-based authentication for protected APIs. |
| bcryptjs | Password security | Hashes passwords before storing them in the database. |
| AI provider API | AI response generation | Processes user prompts and generates conversational responses. |
| Socket.IO | Real-time communication | Supports event-based client-server communication when integrated. |
| Git and GitHub | Version control | Track changes and share project source code. |
| Postman | API testing | Helps verify endpoints, request validation, and authentication. |

### Why PostgreSQL?

PostgreSQL was selected because the application contains related entities such as users, conversations, and messages.

Relational tables and foreign-key constraints help maintain data integrity. They also support queries for conversation history, user-specific records, and administrative statistics.

### Why JWT?

JWT supports authenticated requests to protected backend endpoints. The server can verify a token before allowing access to private resources.

Token verification must be combined with authorization checks to ensure that users can access only their own conversations and that administrative endpoints require an authorized admin role.

### Why Socket.IO?

Socket.IO provides event-based real-time communication and reconnection support. It can be used for message events, typing indicators, and connection status.

A normal HTTP request or Server-Sent Events may be sufficient for simpler chat or streaming requirements. Socket.IO is useful when the application needs bidirectional events.

---

## 4. System Architecture

The application follows a client-server architecture.

```text
                  USER
                   |
                   v
        Next.js + React Frontend
                   |
          Login / Chat / Dashboard
                   |
                   v
          Node.js + Express API
                   |
          Authentication & Validation
                   |
             +-----+------+
             |            |
             v            v
        PostgreSQL     AI Provider
        Database       API / Model
             |            |
             +-----+------+
                   |
                   v
           AI Response / Error
                   |
                   v
          Frontend Chat Interface
```

If Socket.IO is integrated, the frontend can establish a persistent connection with the backend for real-time events. The backend remains responsible for authentication, category validation, AI provider requests, and database operations.

---

## 5. Main Modules

### 5.1 User Authentication

This module manages registration, login, and access to protected features.

Main responsibilities:
- Register new users.
- Validate user credentials.
- Hash passwords before database storage.
- Issue and verify JWTs.
- Restrict access to protected routes.
- Handle invalid or expired sessions.

### 5.2 Category Dashboard

After successful login, the user can be redirected to a dashboard containing five chatbot categories.

| Category | Main Use |
|---|---|
| Healthcare Bot | General health and wellness education. |
| Finance Bot | Budgeting, saving, and financial literacy. |
| Education Bot | Academic explanations and study support. |
| Technology Bot | Programming, debugging, and software development. |
| General Assistant | Everyday questions and general assistance. |

Each category should have its own instructions and response boundaries.

### 5.3 AI Chat Module

The chat module accepts user messages and displays AI-generated responses.

Main responsibilities:
- Accept and validate user input.
- Send requests to the backend.
- Apply the selected category's instructions.
- Display the generated response.
- Show loading indicators while processing.
- Handle failed requests with appropriate messages.

### 5.4 Conversation History

This module stores and retrieves conversations.

The database design includes the following core entities:

- **Users:** User account information and password hashes.
- **Conversations:** Conversation ownership, title, and timestamps.
- **Messages:** Message content, sender role, and creation time.

Each conversation should be associated with the authenticated user. The backend must verify ownership whenever a conversation or its messages are retrieved or modified.

### 5.5 Category Validation and Error Handling

The backend should validate category selection and check whether questions fit the selected assistant's purpose.

Example:

If a user asks an investment question in the Healthcare Bot, the application may respond:

> I'm your Healthcare Assistant, so I can help with general health information. This question is outside my scope. Please switch to the Finance Bot for financial education.

The system should also handle:
- Invalid authentication tokens.
- Missing or invalid AI provider credentials.
- AI rate limits and quota errors.
- Network failures and timeouts.
- Database connection errors.
- Invalid categories and conversation IDs.

Errors should be logged safely on the backend without exposing credentials, stack traces, or private information to users.

---

## 6. Use Cases

### Use Case 1: User Registration and Login

**Actor:** User

**Steps:**
1. The user opens the application.
2. The user registers or enters existing login credentials.
3. The backend validates the request.
4. The backend verifies credentials and issues a JWT when authentication succeeds.
5. The user is redirected to the dashboard.

**Expected result:** The authenticated user can access the application's protected features.

### Use Case 2: Selecting a Chatbot Category

**Actor:** Authenticated user

**Steps:**
1. The user opens the category dashboard.
2. The user selects a category.
3. The application opens the corresponding chat interface.
4. The selected category determines the intended assistant scope.

**Expected result:** The user interacts with the selected specialized assistant.

### Use Case 3: Generating an AI Response

**Actor:** Authenticated user and AI provider

**Steps:**
1. The user enters a question.
2. The frontend submits the message to the backend.
3. The backend validates authentication, input, conversation ownership, and category.
4. The backend sends an appropriate request to the AI provider.
5. The AI provider returns a response.
6. The backend stores the relevant messages.
7. The frontend displays the response.

**Expected result:** The user receives a response associated with the correct conversation.

### Use Case 4: Rejecting an Out-of-Scope Question

**Actor:** Authenticated user

**Steps:**
1. The user opens the Healthcare Bot.
2. The user asks a finance-related question.
3. The backend checks the question against the selected category.
4. If the question is clearly outside the category, the application returns a polite scope message.
5. The user can switch to the Finance Bot.

**Expected result:** The specialized bot avoids presenting unrelated content as a valid in-scope answer.

### Use Case 5: Accessing Chat History

**Actor:** Authenticated user

**Steps:**
1. The user opens conversation history.
2. The frontend requests the user's conversations.
3. The backend identifies the user from the authenticated session.
4. The backend retrieves only conversations belonging to that user.
5. The user selects a conversation to view previous messages.

**Expected result:** The user can revisit their own conversations without accessing another user's data.

### Use Case 6: Handling an AI Provider Failure

**Actor:** User and backend

**Steps:**
1. The user submits a question.
2. The backend attempts to contact the AI provider.
3. The request fails because of a timeout, invalid credentials, quota limits, or another provider issue.
4. The backend records safe diagnostic information.
5. The frontend displays an understandable error and, where appropriate, offers a retry.

**Expected result:** The application fails gracefully instead of crashing or displaying sensitive internal details.

---

## 7. Screenshots and Explanation of Project Working

Add actual screenshots from the running application in the `docs/screenshots/` directory.

Suggested directory structure:

```text
ai-chatbot-assistant/
├── frontend/
├── backend/
├── docs/
│   └── screenshots/
│       ├── 01-login.png
│       ├── 02-register.png
│       ├── 03-dashboard.png
│       ├── 04-healthcare-chat.png
│       ├── 05-finance-chat.png
│       ├── 06-out-of-scope.png
│       ├── 07-chat-history.png
│       ├── 08-error-handling.png
│       └── 09-admin-dashboard.png
└── README.md
```

Only include screenshots for features that have actually been implemented. For example, omit `09-admin-dashboard.png` until the admin panel exists.

### Screenshot 1: Login Page

![Login Page](docs/screenshots/01-login.png)

**Explanation:** The login page allows registered users to authenticate using their credentials. The backend validates the credentials and returns an authentication token when successful. The frontend then redirects the user to the dashboard.

### Screenshot 2: Registration Page

![Registration Page](docs/screenshots/02-register.png)

**Explanation:** New users can create an account by providing the required details. The backend validates the input and stores the account with a securely hashed password.

### Screenshot 3: Category Dashboard

![Category Dashboard](docs/screenshots/03-dashboard.png)

**Explanation:** After login, users can view the available chatbot categories. Selecting a category opens the relevant chat interface.

### Screenshot 4: Healthcare Chat

![Healthcare Chat](docs/screenshots/04-healthcare-chat.png)

**Explanation:** The Healthcare Bot provides general health and wellness information. Responses should include relevant safety guidance and should not claim to replace professional medical care.

### Screenshot 5: Finance Chat

![Finance Chat](docs/screenshots/05-finance-chat.png)

**Explanation:** The Finance Bot assists with financial literacy, budgeting, and other in-scope financial education questions.

### Screenshot 6: Error Handling

![Error Handling](docs/screenshots/06-error-handling.png)

**Explanation:** The application displays an appropriate error message when a request fails. Detailed diagnostics remain on the server, while the frontend avoids exposing secrets or internal stack traces.

### Screenshot 7:Admin Dashboards

![Admin Dashboard](docs/screenshots/07-admin-dashboard.png)

**Explanation:** If implemented, the admin dashboard can display aggregated application statistics, AI request failures, category usage, and feedback metrics. Access must be restricted to authorized administrators.
![Admin Dashboard](docs/screenshots/08-user.png)
![Admin Dashboard](docs/screenshots/09-AiMonitoring.png)
![Admin Dashboard](docs/screenshots/10-categories.png)

---

## 8. Database Design

The core database tables are:

### Users

Stores registered user information.

- `id`: Primary key.
- `name`: User's display name.
- `email`: Unique email address.
- `password_hash`: Hashed password.
- `created_at`: Account creation timestamp.
- `updated_at`: Last update timestamp.

### Conversations

Stores conversation metadata.

- `id`: Primary key.
- `user_id`: Foreign key referencing the user.
- `title`: Conversation title.
- `created_at`: Creation timestamp.
- `updated_at`: Last update timestamp.

### Messages

Stores individual chat messages.

- `id`: Primary key.
- `conversation_id`: Foreign key referencing the conversation.
- `role`: Sender role, such as `user` or `assistant`.
- `content`: Message text.
- `created_at`: Message creation timestamp.

**Future enhancement:** Add a category field to conversations and introduce suitable feedback or AI request logging tables if required. Use database migrations rather than recreating existing tables.

---

## 9. Installation and Setup

### Prerequisites

Install the following software:

- Node.js and npm.
- PostgreSQL.
- pgAdmin.
- Git.
- An API key for the configured AI provider.

### Step 1: Clone the Repository

```bash
git clone <your-repository-url>
cd ai-chatbot-assistant
```

Replace `<your-repository-url>` with the actual repository URL.

### Step 2: Configure the Backend

```bash
cd backend
npm install
```

Create a `.env` file using the variable names required by your existing backend.

Example:

```env
PORT=5000
FRONTEND_URL=http://localhost:3000

DB_HOST=localhost
DB_PORT=5432
DB_NAME=ai_chatbot_db
DB_USER=postgres
DB_PASSWORD=your_local_database_password

JWT_SECRET=your_secure_random_secret
AI_API_KEY=your_ai_provider_api_key
```

**Important:** `AI_API_KEY` is an example name. Use the exact variable expected by your configured AI provider and application code.

Never commit `.env` files or expose secrets in screenshots, source code, or GitHub.

### Step 3: Set Up PostgreSQL

1. Open pgAdmin.
2. Create a database named `ai_chatbot_db`, unless it already exists.
3. Create the required tables using the project's SQL schema or migration files.
4. Configure the database credentials in the backend environment.
5. Test the database connection.

Do not run table creation statements repeatedly against an existing database without checking whether the tables already exist.

### Step 4: Start the Backend

```bash
npm run dev
```

Verify the backend using its configured health endpoint. If the project uses `/api/health`, open:

```text
http://localhost:5000/api/health
```

### Step 5: Start the Frontend

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the frontend at:

```text
http://localhost:3000
```

If the application uses different environment variable names, ports, or startup scripts, follow the actual project configuration.

---

## 10. Testing and Validation

The following scenarios should be tested before presenting or submitting the project:

| Test Case | Expected Result |
|---|---|
| Register a valid user | Account is created successfully. |
| Register with a duplicate email | Clear validation error is displayed. |
| Login with valid credentials | User is authenticated. |
| Login with invalid credentials | Access is denied safely. |
| Access a protected route without a token | Request is rejected. |
| Send an in-scope question | Appropriate AI response is returned. |
| Send an out-of-scope question | Category limitation is communicated. |
| Save a conversation | Messages persist in PostgreSQL. |
| Open chat history | Only the authenticated user's conversations are returned. |
| Use an invalid AI API key | A safe, understandable error is displayed. |
| Simulate a database failure | The application handles the failure gracefully. |
| Disconnect real-time communication | The UI handles connection loss if Socket.IO is implemented. |
| Access admin endpoints as a normal user | Access is denied if admin functionality is implemented. |

Record the actual test results during development. Do not describe untested scenarios as successful.

---

## 11. Limitations

- AI-generated responses may contain inaccurate or incomplete information.
- Category classification may incorrectly accept or reject ambiguous questions.
- AI response generation depends on provider availability, credentials, usage limits, and network connectivity.
- Real-time functionality depends on the correct integration and configuration of the selected communication technology.
- Advanced analytics, admin controls, and feedback reporting require additional implementation if not already present.
- Healthcare and financial responses require appropriate safety measures and must not be presented as guaranteed professional advice.

---

## 12. Future Enhancements

Potential improvements include:

- Real-time AI response streaming.
- Better category classification and scope validation.
- Conversation search, rename, and deletion.
- User preferences and light/dark themes.
- Response ratings and feedback collection.
- Admin dashboard with usage and error analytics.
- Rate limiting and stronger abuse prevention.
- Automated tests and deployment through a production hosting platform.
- Improved accessibility and multilingual support.

---

## 13. Conclusion

The AI Chatbot Assistant demonstrates the development of a full-stack conversational AI application using modern web technologies.

By combining a Next.js frontend, an Express backend, PostgreSQL persistence, JWT authentication, and AI provider integration, the project provides a foundation for a secure and extensible chatbot platform.

Its category-based approach aims to make interactions more relevant by organizing assistance into healthcare, finance, education, technology, and general-purpose domains. Conversation history, input validation, and meaningful error handling further improve usability and reliability.

The project also provides opportunities to explore real-time communication, AI response monitoring, user feedback, and administrative analytics.

Overall, this project brings together frontend development, backend API design, database management, authentication, and AI integration in a practical full-stack application.

---

## 14. Author

**Faiza Naziri**

MCA Graduate | Full-Stack Development | Python | React | Node.js | PostgreSQL | AI Integration

- GitHub: [Add your GitHub profile]
- LinkedIn: [Add your LinkedIn profile]

---

## 15. License

Choose and add an appropriate license, such as the MIT License, if you intend to distribute the project under those terms.
