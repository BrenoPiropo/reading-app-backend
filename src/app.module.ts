import { CatalogModule } from './catalog/catalog.module';
import { SocialScopeGuard } from './common/social-scope.guard';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BooksModule } from './books/books.module';
import { SessionsModule } from './sessions/sessions.module';
import { InsightsModule } from './insights/insights.module';
import { ReviewsModule } from './reviews/reviews.module';
import { UsersModule } from './users/users.module';
import { ClubsModule } from './clubs/clubs.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { validateEnvironment } from './config/environment';
import {databaseSecurity} from './config/database-security';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ObservabilityExtensionsController } from './common/observability-extensions.controller';
import { ObservabilityController } from './common/observability.controller';
import { FeedModule } from './feed/feed.module';
import { NotificationsModule } from './notifications/notifications.module';
import { GamificationModule } from './gamification/gamification.module';

@Module({ imports: [ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }), ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]), TypeOrmModule.forRootAsync({ inject: [ConfigService], useFactory: (c: ConfigService) => ({ type: 'mysql', host: c.get('DB_HOST', 'localhost'), port: Number(c.get('DB_PORT', 3306)), username: c.get('DB_USER', 'root'), password: c.get('DB_PASSWORD', ''), database: c.get('DB_NAME', 'reading_app_db'), entities: [__dirname + '/**/*.entity{.ts,.js}'], migrations: [__dirname + '/database/migrations/*{.ts,.js}'], ...databaseSecurity(c.get("DB_HOST","localhost"),c.get("APP_ENV"),c.get("DB_TLS_CA")), migrationsRun: c.get('NODE_ENV') === 'production' && !['staging','production'].includes(c.get('APP_ENV','')), timezone: "Z", dateStrings: ["DATE"], synchronize: false }) }), CatalogModule, BooksModule, SessionsModule, InsightsModule, ReviewsModule, UsersModule, ClubsModule, AuthModule, FeedModule, GamificationModule, NotificationsModule], controllers: [AppController, ObservabilityController, ObservabilityExtensionsController], providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }, { provide: APP_GUARD, useClass: JwtAuthGuard }, { provide: APP_GUARD, useClass: SocialScopeGuard }] })
export class AppModule {
}
