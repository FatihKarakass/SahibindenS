# Web Scraping Bot

Modern web scraping bot with multiple implementation approaches.

## Features

- **PHP Implementation**: Classic cURL-based scraping
- **Node.js Implementation**: Puppeteer-based scraping with Cloudflare bypass
- **Data Extraction**: Categories, listings, and detailed information
- **Flexible Output**: JSON format with customizable data fields

## Structure

```
├── data/                    # All extracted data files
├── sahibinden.class.php     # PHP scraping class
├── fetch_categories.js      # Node.js category fetcher
├── fetch_list.js           # Node.js listing fetcher
├── fetch_detail.js         # Node.js detail fetcher
└── index.php               # PHP usage example
```

## Requirements

### PHP Version
- PHP 7.4+ (for PHP implementation)

### Node.js Version
- Node.js 16+ (for Node.js implementation)
- Required packages: `puppeteer`, `puppeteer-extra`, `puppeteer-extra-plugin-stealth`

## Installation

### PHP Setup
```bash
# No additional dependencies required
php index.php
```

### Node.js Setup
```bash
npm install
# Set cookies environment variable
export SAHIBINDEN_COOKIES="your_cookies_here"
```

## Usage Examples

### PHP Usage
```php
<?php
require 'sahibinden.class.php';

// Get main categories
$categories = Sahibinden::Kategori();

// Get sub-categories
$subCategories = Sahibinden::Kategori('emlak');

// Get listings
$listings = Sahibinden::Liste('emlak');
$listings = Sahibinden::Liste('emlak', 20); // Page 2
?>
```

### Node.js Usage
```bash
# Fetch categories
node fetch_categories.js

# Fetch listings
CATEGORY_URI='emlak' PAGING_OFFSET=0 node fetch_list.js

# Fetch details
LIST_FILE='list_emlak_0.json' node fetch_detail.js
```

## Data Output

The bot extracts structured data including:
- Basic information (title, price, URL)
- Detailed properties
- Value-affecting properties with analysis
- Clean, formatted data ready for analysis

## Notes

- Use responsibly and respect website terms of service
- Implement appropriate delays between requests
- Handle rate limiting and blocking gracefully
