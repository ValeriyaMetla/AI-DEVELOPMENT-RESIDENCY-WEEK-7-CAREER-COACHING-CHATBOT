import Chat from "./Chat";

export default function Home() {
  return (
    <main>
      <header className="app-header">
        <h1>Career Coaching Chatbot</h1>
        <p className="tagline">
          Explore careers and what they take — grounded only in the U.S. Department
          of Labor O*NET dataset. I don&apos;t cover pay or job outlook, and I&apos;ll
          say so when I don&apos;t have something.
        </p>
      </header>
      <Chat />
    </main>
  );
}
