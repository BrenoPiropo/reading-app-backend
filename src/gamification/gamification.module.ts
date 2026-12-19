import { APP_INTERCEPTOR } from '@nestjs/core';
import { GamificationMutationInterceptor } from './gamification-mutation.interceptor';
import { Module } from '@nestjs/common';
import { GamificationController } from './gamification.controller';
import { GamificationService } from './gamification.service';
@Module({controllers:[GamificationController],providers:[GamificationService,{provide:APP_INTERCEPTOR,useClass:GamificationMutationInterceptor}],exports:[GamificationService]})
export class GamificationModule{}
