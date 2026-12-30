// Übergang vom 28.12.2026: Wer noch die alte Startseite im Speicher hat, landet sofort in der neuen App.
if (!location.search) location.replace(`./?v=${Date.now()}${location.hash}`);
