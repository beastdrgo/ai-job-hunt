import "./globals.css";

export const metadata = {
  title: "Job hunt",
  description: "Private dashboard for tracking AI job applications.",
  robots: { index: false, follow: false },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f2f4f8",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <div className="sky" aria-hidden="true">
          <i className="b1" />
          <i className="b2" />
          <i className="b3" />
        </div>
        {children}
      </body>
    </html>
  );
}
