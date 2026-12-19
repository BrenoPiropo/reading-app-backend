import { Global,Module } from '@nestjs/common';import { NotificationsController } from './notifications.controller';import { NotificationsService } from './notifications.service';
import { ExpoPushProvider } from "./expo-push.provider";
@Global() @Module({controllers:[NotificationsController],providers:[NotificationsService,ExpoPushProvider],exports:[NotificationsService]}) export class NotificationsModule{}
