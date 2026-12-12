# Chess Profile

A modern web application for viewing and analyzing Chess.com player statistics with an elegant UI and efficient caching system.

## Overview

Chess Profile is a Next.js application that allows users to search for Chess.com players and view their statistics in a beautifully designed interface. The application provides detailed insights into a player's performance, including:

- Current rating for the selected game mode
- Win/loss/draw statistics
- Current win streak for the selected game mode
- Visual representation of performance metrics

## Architecture

The application follows a clean, layered architecture:

- **Client**: React components that handle the user interface and interactions
- **Database**: Firebase Firestore to store player data
- **Internal API**: Next.js API routes that handle authentication and data processing
- **External API**: Chess.com's public API for player data

## Key Features

- **Real-time statistics**: Fetch the latest player data from Chess.com
- **Data Storage**: Firebase Firestore to store player data
- **Responsive design**: Beautiful UI that works on desktop and mobile
- **Error handling**: Graceful handling of API failures with retry mechanisms
- **Authentication**: API key protection for internal endpoints
- **Win streak calculation**: Specialized algorithm to determine current win streaks

## Technologies Used

- **Frontend**: React, TypeScript, Tailwind CSS v4, shadcn/ui, Radix UI
- **Backend**: Next.js API Routes
- **Database**: Firebase Firestore
- **Data Fetching**: Fetch API with retry mechanism
- **Date/Time Handling**: Luxon
- **Deployment**: Vercel (or your deployment platform)

## Usage

1. Enter a valid Chess.com username in the search box
2. View detailed statistics about the player
3. Click on specific metrics to see additional details
4. Choose a Game mode: All, Rapid, Blitz, or Bullet
5. Choose a Time period: 7D, 30D, 90D, 1Y, or All

Game mode All combines Rapid, Blitz, and Bullet. Time period All uses the
existing lifetime profile stats. The other time periods count completed, rated
standard-chess games in rolling windows: 7D, 30D, and 90D cover the last 7, 30,
and 90 days; 1Y covers the last 365 days. Recent history loads on demand and
its summaries are cached for one hour.

Both filters apply to Wins, Draws, Losses, Total games, Win percentage, and the
outcome detail tables. Win percentage includes draws in the total and displays
a dash when there are no games.

The current rating and Win Streak badges appear only when Rapid, Blitz, or
Bullet is selected; both are hidden for Game mode All. The rating belongs to
the selected mode and is unaffected by the time period. Win Streak counts
consecutive wins in the selected mode, using rated standard chess games from the
last 90 days. Losses and draws in that mode end the streak. The time period
filter has no effect on the streak. Click either badge to see its details.

Run `npm test` for date-window, result classification, archive, and API cache tests.

## Code Structure

- `/src/components`: UI components
- `/src/pages`: Next.js pages and API routes
- `/src/utils`: Utility functions for data processing
- `/src/middlewares`: API middleware (authentication)
- `/src/types.ts`: TypeScript type definitions

## Performance Optimizations

- **Caching**: Responses are cached in Firebase Firestore for 1 hour
- **Retry Mechanism**: API calls use exponential backoff for reliability
- **Minimal Dependencies**: Lightweight dependency footprint

## Potential Future Improvements

- Add rating history charts over time
- Add comparative analysis between players

## License

[MIT](LICENSE)

## Author

[Ricky DeFazio](https://rickydefazio.github.io/)

---

Feel free to reach out with any questions or improvements!
