import "./styles.css";

export const metadata = {
  title: "UGN.AI · Filipino Sign Language Dictionary",
  description:
    "Explore English and Filipino vocabulary in the UGN.AI dictionary prototype.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
