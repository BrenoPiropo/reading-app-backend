import { socialActionAllowed, socialEnabled } from './social-scope.guard';
describe('reading MVP scope', () => {
  it('fails closed in release even if enabled by accident', () => {
    expect(socialEnabled({ NODE_ENV: 'production', APP_ENV: 'production', SOCIAL_ENABLED: 'true' })).toBe(false);
    expect(socialEnabled({ NODE_ENV: 'production', SOCIAL_ENABLED: 'true' })).toBe(false);
    expect(socialEnabled({ NODE_ENV:'production',APP_ENV:'development',SOCIAL_ENABLED:'true',DB_HOST:'127.0.0.1',DB_NAME:'readingapp_production' })).toBe(false);
    expect(socialEnabled({ NODE_ENV:'production',APP_ENV:'development',SOCIAL_ENABLED:'true',DB_HOST:'127.0.0.1',DB_NAME:'readingapp_fs01_ci' })).toBe(true);
    expect(socialEnabled({ APP_ENV: 'development', SOCIAL_ENABLED: 'true' })).toBe(true);
    expect(socialEnabled({ NODE_ENV: 'test', SOCIAL_ENABLED: 'false' })).toBe(false);
  });
  it('blocks discovery, chat, public profiles and publication but preserves personal reading and revocation', () => {
    for (const method of ['findPublic', 'publicPage', 'create', 'join', 'find', 'messagesPage', 'message', 'update', 'goal']) expect(socialActionAllowed('ClubsController', method)).toBe(false);
    expect(socialActionAllowed('ClubsController','findMine')).toBe(true);
    expect(socialActionAllowed('ClubsController','transfer')).toBe(true);
    expect(socialActionAllowed('FeedController','page')).toBe(false);
    expect(socialActionAllowed('GamificationController','leaderboard')).toBe(false);
    expect(socialActionAllowed('GamificationController','profile')).toBe(true);
    for (const controller of ['InsightsController','ReviewsController']) {
      expect(socialActionAllowed(controller,'setVisibility',{isPublic:true})).toBe(false);
      expect(socialActionAllowed(controller,'setVisibility',{isPublic:false})).toBe(true);
    }
    expect(socialActionAllowed('UsersController','setPrivacy',{publicProfile:true})).toBe(false);
    expect(socialActionAllowed('UsersController','setPrivacy',{publicProfile:false})).toBe(true);
  });
});

