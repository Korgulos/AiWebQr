CREATE TABLE blog_posts (
    slug text PRIMARY KEY CHECK (char_length(slug) <= 100 AND slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
    description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 160),
    body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 30000),
    published_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX blog_posts_published_idx ON blog_posts (published_at DESC, slug)
    WHERE published_at IS NOT NULL;

INSERT INTO blog_posts (slug, title, description, body) VALUES (
    'static-vs-dynamic-qr-codes',
    'Static vs. dynamic QR codes: which one should you print?',
    'Learn when to use a static QR code, when to choose an editable campaign link, and what to check before printing.',
    $article$A QR code on a flyer can outlive the page it points to. Before you export the artwork, decide whether the destination will stay the same for as long as the material is in use.

## When a static QR code is enough

A static QR code stores its content directly in the pattern. If it holds your guest Wi-Fi details, a phone can read those details from the code itself. If it holds a URL, the phone opens that exact URL. The page at that URL can still change, but changing the encoded address requires a new QR code.

Use a static code for stable information or a URL you already control and can keep working. It is a simple option for a Wi-Fi sign at the front desk or a link printed on a short-lived event handout.

## When to use a dynamic QR code

A dynamic QR code points to a campaign link that redirects visitors to your current destination. You can update the destination in the campaign while keeping the same QR code on the poster, packaging or business card.

For example, print one campaign code on a countertop sign and direct it to this month's menu. When the menu changes, update the campaign destination. Scan the original sign after the change to confirm it opens the new page.

## What to check before printing

Scan a proof at the size and distance your visitors will use. Leave a clear border around the code, keep the pattern distinct from the background and verify that the destination works on a phone using mobile data.

If the same sign will stay up through several campaigns, set up the editable link before sending the artwork to print.$article$
);
