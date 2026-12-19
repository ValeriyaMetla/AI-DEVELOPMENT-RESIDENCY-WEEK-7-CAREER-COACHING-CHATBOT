import Chat from "./Chat";

export default function Home() {
  return (
    <main>
      <header className="app-header">
        <h1>Find work that actually fits you</h1>
        <p className="tagline">
          Not sure what&apos;s next? Let&apos;s work it out together, starting from
          what you&apos;re already good at.
        </p>
      </header>
      <Chat />
    </main>
  );
}
